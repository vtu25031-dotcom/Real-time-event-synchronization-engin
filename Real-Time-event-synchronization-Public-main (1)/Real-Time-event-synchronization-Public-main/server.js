const express = require('express');
const mysql = require('mysql2/promise');
const bodyParser = require('body-parser');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const session = require('express-session');
const path = require('path');

const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

app.use(cors());
app.use(bodyParser.json());
app.use(session({
    secret: 'event_sync_secret',
    resave: false,
    saveUninitialized: true
}));

// Serve frontend static files
app.use(express.static(path.join(__dirname, 'frontend')));

// WebSocket Logic
io.on('connection', (socket) => {
    console.log('User connected to socket:', socket.id);
});

let pool;
async function initDB() {
    try {
        // Create a temporary connection to root without database to create it if needed
        const tempConn = await mysql.createConnection({
            host: 'localhost',
            user: 'root',
            password: '020502'
        });
        await tempConn.query('CREATE DATABASE IF NOT EXISTS event_sync_db');
        await tempConn.end();

        pool = mysql.createPool({
            host: 'localhost',
            user: 'root',
            password: '020502',
            database: 'event_sync_db',
            waitForConnections: true,
            connectionLimit: 10,
            queueLimit: 0
        });

        // Test connection
        await pool.query('SELECT 1');

        // Ensure tables exist
        await pool.query(`
            CREATE TABLE IF NOT EXISTS users (
                id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(100) NOT NULL,
                email VARCHAR(100) UNIQUE NOT NULL,
                password VARCHAR(255) NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);
        await pool.query(`
            CREATE TABLE IF NOT EXISTS events (
                id INT AUTO_INCREMENT PRIMARY KEY,
                title VARCHAR(150) NOT NULL,
                description TEXT,
                date DATE NOT NULL,
                time TIME NOT NULL,
                location VARCHAR(200),
                created_by INT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
            )
        `);
        await pool.query(`
            CREATE TABLE IF NOT EXISTS notifications (
                id INT AUTO_INCREMENT PRIMARY KEY,
                user_id INT,
                message VARCHAR(255) NOT NULL,
                is_read BOOLEAN DEFAULT FALSE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        `);

        console.log('Connected to MySQL Database and verified schema.');
    } catch (e) {
        console.error('MySQL connection failed:', e.message);
        process.exit(1); 
    }
}
initDB();

// Helper to notify all clients about event updates
const notifyEventUpdate = (type, data) => {
    io.emit('event_update', { type, data });
};

// AUTH ROUTES
app.post('/api/auth/register', async (req, res) => {
    const { name, email, password } = req.body;
    const hash = bcrypt.hashSync(password, 10);

    try {
        await pool.query('INSERT INTO users (name, email, password) VALUES (?, ?, ?)', [name, email, hash]);
        res.json({ success: true });
    } catch (e) {
        res.json({ success: false, error: 'Email might already exist.' });
    }
});

app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body;

    try {
        const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
        const user = rows[0];

        if (user && bcrypt.compareSync(password, user.password)) {
            req.session.user_id = user.id;
            req.session.user_name = user.name;
            res.json({ success: true });
        } else {
            res.json({ success: false, error: 'Invalid credentials' });
        }
    } catch (e) {
        res.status(500).json({ success: false, error: 'Database error' });
    }
});

app.get('/api/auth/logout', (req, res) => {
    req.session.destroy();
    res.json({ success: true });
});

app.get('/api/auth/me', (req, res) => {
    if (req.session.user_id) {
        res.json({ success: true, user: { id: req.session.user_id, name: req.session.user_name } });
    } else {
        res.json({ success: false });
    }
});

// EVENTS ROUTES
const requireAuth = (req, res, next) => {
    if (!req.session.user_id) return res.json({ success: false, error: 'Unauthorized' });
    next();
};

app.get('/api/events/list', requireAuth, async (req, res) => {
    try {
        const [events] = await pool.query(`
            SELECT e.*, u.name as organizer 
            FROM events e JOIN users u ON e.created_by = u.id 
            ORDER BY e.date ASC, e.time ASC
        `);
        res.json({ success: true, events });
    } catch (e) {
        res.status(500).json({ success: false, error: 'Database error' });
    }
});

app.post('/api/events/create', requireAuth, async (req, res) => {
    const { title, description, date, time, location } = req.body;
    const user_id = req.session.user_id;

    try {
        const [result] = await pool.query('INSERT INTO events (title, description, date, time, location, created_by) VALUES (?, ?, ?, ?, ?, ?)',
            [title, description, date, time, location, user_id]);
        
        // Fetch the newly created event with organizer name
        const [freshRows] = await pool.query('SELECT e.*, u.name as organizer FROM events e JOIN users u ON e.created_by = u.id WHERE e.id = ?', [result.insertId]);
        const newEvent = freshRows[0];

        const msg = "New event created: " + title;
        await pool.query('INSERT INTO notifications (user_id, message) SELECT id, ? FROM users WHERE id != ?', [msg, user_id]);
        
        notifyEventUpdate('create', newEvent);
        io.emit('notification', { type: 'global_info', message: msg, excludeUser: user_id });

        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ success: false, error: 'Database error' });
    }
});

app.post('/api/events/update', requireAuth, async (req, res) => {
    const { id, title, description, date, time, location } = req.body;
    const user_id = req.session.user_id;

    try {
        const [result] = await pool.query('UPDATE events SET title=?, description=?, date=?, time=?, location=? WHERE id=? AND created_by=?',
            [title, description, date, time, location, id, user_id]);

        if (result.affectedRows > 0) {
            const msg = "Event updated: " + title;
            await pool.query('INSERT INTO notifications (user_id, message) SELECT id, ? FROM users WHERE id != ?', [msg, user_id]);
            
            const [updatedRows] = await pool.query('SELECT e.*, u.name as organizer FROM events e JOIN users u ON e.created_by = u.id WHERE e.id = ?', [id]);
            notifyEventUpdate('update', updatedRows[0]);
            
            res.json({ success: true });
        } else {
            res.json({ success: false, error: 'Permission denied' });
        }
    } catch (e) {
        res.status(500).json({ success: false, error: 'Database error' });
    }
});

app.post('/api/events/delete', requireAuth, async (req, res) => {
    const { id } = req.body;
    const user_id = req.session.user_id;

    try {
        const [result] = await pool.query('DELETE FROM events WHERE id=? AND created_by=?', [id, user_id]);
        if (result.affectedRows > 0) {
            notifyEventUpdate('delete', { id });
            res.json({ success: true });
        } else {
            res.json({ success: false, error: 'Permission denied' });
        }
    } catch (e) {
        res.status(500).json({ success: false, error: 'Database error' });
    }
});

// NOTIFICATIONS ROUTES
app.get('/api/notifications/get', requireAuth, async (req, res) => {
    const user_id = req.session.user_id;
    try {
        const [notifications] = await pool.query('SELECT * FROM notifications WHERE user_id = ? AND is_read = FALSE ORDER BY created_at DESC', [user_id]);
        res.json({ success: true, notifications });
    } catch (e) {
        res.status(500).json({ success: false, error: 'Database error' });
    }
});

app.post('/api/notifications/read', requireAuth, async (req, res) => {
    const { id } = req.body;
    const user_id = req.session.user_id;

    try {
        await pool.query('UPDATE notifications SET is_read = TRUE WHERE id = ? AND user_id = ?', [id, user_id]);
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ success: false, error: 'Database error' });
    }
});

// Redirect root to frontend
app.get('/', (req, res) => res.redirect('/index.html'));

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Node.js Server running on http://localhost:${PORT}`);
});

# Real-Time Event Synchronization Gravity

A premium, real-time event synchronization system featuring a gravity-based physics engine (Matter.js) for interactive data visualization. Built with Node.js, Express, Socket.io, and MySQL.

## 🚀 Key Features
- **Orbital Visualization**: Events are represented as floating nodes that respond to gravity and user interaction.
- **Real-Time Sync**: Add, edit, or delete events and see the changes reflected instantly across all connected clients.
- **Physics-Driven UI**: Built with Matter.js and GSAP for a high-end, immersive experience.
- **Secure Auth**: Session-based authentication with bcrypt password hashing.

## 🛠️ Setup Instructions

1. **Prerequisites**:
   - Install **Node.js** (v16+)
   - Install **MySQL** (XAMPP/WAMP or local MySQL server)

2. **Database Setup**:
   - Start your MySQL server.
   - The application will automatically create the `event_sync_db` database and required tables on first run.
   - Credentials can be configured in `server.js` (Default: `root` / `020502`).

3. **Installation**:
   ```bash
   npm install
   ```

4. **Running the App**:
   ```bash
   node server.js
   ```
   - Open your browser to `http://localhost:3000`.
   - Register a new account and log in.
   - Open multiple windows to witness real-time orbital synchronization.

## 📂 Project Structure
- `server.js`: Main backend logic and API endpoints.
- `frontend/`: Static assets (HTML, CSS, JS).
  - `js/gravity.js`: Physics engine implementation.
  - `js/dashboard.js`: Real-time UI updates and event management.
- `schema.sql`: Database schema reference.

Enjoy the orbit!

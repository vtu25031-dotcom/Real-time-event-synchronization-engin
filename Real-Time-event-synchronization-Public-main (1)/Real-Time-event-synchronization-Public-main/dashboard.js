let currentUser = null;
let currentEvents = [];
const socket = io();

document.addEventListener('DOMContentLoaded', async () => {
    // Auth Check
    const authRes = await fetch('/api/auth/me');
    const authData = await authRes.json();
    if (!authData.success) {
        window.location.href = 'index.html';
        return;
    }
    currentUser = authData.user;
    document.getElementById('user-display').innerText = `Pilot: ${currentUser.name}`;

    // Elements
    const modal = document.getElementById('event-modal');
    const formEvent = document.getElementById('form-event');
    const btnAdd = document.getElementById('btn-add-event');
    const closeBtn = document.querySelector('.close-btn');
    const btnLogout = document.getElementById('btn-logout');
    const notiBtn = document.getElementById('noti-btn');
    const notiDropdown = document.getElementById('noti-dropdown');

    // Listeners
    btnAdd.addEventListener('click', () => {
        formEvent.reset();
        document.getElementById('ev-id').value = '';
        document.getElementById('modal-title').innerText = 'Deploy New Event';
        modal.classList.remove('hidden');
    });

    closeBtn.addEventListener('click', () => modal.classList.add('hidden'));

    btnLogout.addEventListener('click', async () => {
        await fetch('/api/auth/logout');
        window.location.href = 'index.html';
    });

    notiBtn.addEventListener('click', () => {
        notiDropdown.classList.toggle('hidden');
    });

    formEvent.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('ev-id').value;
        const payload = {
            id: id,
            title: document.getElementById('ev-title').value,
            description: document.getElementById('ev-desc').value,
            date: document.getElementById('ev-date').value,
            time: document.getElementById('ev-time').value,
            location: document.getElementById('ev-loc').value
        };

        const action = id ? 'update' : 'create';
        await fetch(`/api/events/${action}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        modal.classList.add('hidden');
        // socket will handle UI update
    });

    document.getElementById('search-events').addEventListener('input', () => {
        renderEvents();
    });
    
    document.getElementById('filter-date').addEventListener('change', renderEvents);

    // Initial Fetch
    await fetchEvents();
    fetchNotifications();

    // Socket Events (Real-Time Innovation)
    socket.on('event_update', (data) => {
        console.log('Real-time event sync:', data);
        if (data.type === 'create') {
            currentEvents.push(data.data);
            gravity.addEventNode(data.data);
        } else if (data.type === 'update') {
            const idx = currentEvents.findIndex(e => e.id == data.data.id);
            if (idx !== -1) currentEvents[idx] = data.data;
            gravity.updateEventNode(data.data);
        } else if (data.type === 'delete') {
            currentEvents = currentEvents.filter(e => e.id != data.data.id);
            gravity.removeEventNode(data.data.id);
        }
        renderEvents();
    });

    socket.on('notification', (data) => {
        showGlobalNotification(data.message);
        fetchNotifications();
    });
});

async function fetchEvents() {
    try {
        const res = await fetch('/api/events/list');
        const data = await res.json();
        if (data.success) {
            currentEvents = data.events;
            gravity.syncWithList(currentEvents);
            renderEvents();
        }
    } catch (e) { console.error('Error fetching events', e); }
}

function renderEvents() {
    const container = document.getElementById('events-container');
    const searchQuery = document.getElementById('search-events').value.toLowerCase();
    const filterDate = document.getElementById('filter-date').value;

    container.innerHTML = '';

    const filtered = currentEvents.filter(ev => {
        const matchTitle = ev.title.toLowerCase().includes(searchQuery);
        const matchDate = filterDate ? ev.date === filterDate : true;
        return matchTitle && matchDate;
    });

    filtered.forEach(ev => {
        const card = document.createElement('div');
        card.className = 'event-card glass-panel';
        const isOwner = ev.created_by == currentUser.id;

        card.innerHTML = `
            <div class="event-title">${ev.title}</div>
            <div class="event-meta">
                📍 ${ev.location} <br>
                📅 ${ev.date} @ ${ev.time} <br>
                👤 Pilot: ${ev.organizer}
            </div>
            <div class="event-desc">${ev.description}</div>
            <div class="event-actions">
                ${isOwner ? `
                    <button class="btn btn-primary btn-sm" onclick='editEvent(${JSON.stringify(ev).replace(/'/g, "&#39;")})'>Edit</button>
                    <button class="btn btn-danger btn-sm" onclick="deleteEvent(${ev.id})">Delete</button>
                ` : '<span class="read-only-badge">Satellite View</span>'}
            </div>
        `;
        container.appendChild(card);
    });
}

window.editEvent = function (ev) {
    document.getElementById('ev-id').value = ev.id;
    document.getElementById('ev-title').value = ev.title;
    document.getElementById('ev-desc').value = ev.description;
    document.getElementById('ev-date').value = ev.date;
    document.getElementById('ev-time').value = ev.time;
    document.getElementById('ev-loc').value = ev.location;
    document.getElementById('modal-title').innerText = 'Recalibrate Event';
    document.getElementById('event-modal').classList.remove('hidden');
}

window.deleteEvent = async function (id) {
    if (confirm('Deorbit this event?')) {
        await fetch('/api/events/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id })
        });
    }
}

async function fetchNotifications() {
    const res = await fetch('/api/notifications/get');
    const data = await res.json();
    if (data.success) {
        document.getElementById('noti-count').innerText = data.notifications.length;
        const dropdown = document.getElementById('noti-dropdown');
        dropdown.innerHTML = '';
        if (data.notifications.length === 0) {
            dropdown.innerHTML = '<div class="noti-item text-muted">Awaiting signals...</div>';
        } else {
            data.notifications.forEach(n => {
                const item = document.createElement('div');
                item.className = 'noti-item';
                item.innerHTML = `
                    <p class="noti-msg">${n.message}</p>
                    <small class="text-muted cursor-pointer" onclick="markRead(${n.id})">Clear signal</small>
                `;
                dropdown.appendChild(item);
            });
        }
    }
}

window.markRead = async function (id) {
    await fetch('/api/notifications/read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id })
    });
    fetchNotifications();
}

function showGlobalNotification(msg) {
    const toast = document.createElement('div');
    toast.className = 'global-toast glass-panel animate-toast';
    toast.innerText = msg;
    document.body.appendChild(toast);
    setTimeout(() => {
        toast.remove();
    }, 4000);
}


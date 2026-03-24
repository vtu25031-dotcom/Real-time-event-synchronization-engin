/**
 * Gravity Engine for Event nodes
 * Uses Matter.js for physics simulation
 */

class GravityEngine {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        this.engine = Matter.Engine.create();
        this.render = Matter.Render.create({
            element: this.container,
            engine: this.engine,
            options: {
                width: window.innerWidth,
                height: window.innerHeight,
                wireframes: false,
                background: 'transparent'
            }
        });

        this.engine.gravity.y = 0; // No downward gravity

        this.bodies = new Map(); // eventId -> body
        this.runner = Matter.Runner.create();
        
        // Mouse interaction
        const mouse = Matter.Mouse.create(this.render.canvas);
        const mouseConstraint = Matter.MouseConstraint.create(this.engine, {
            mouse: mouse,
            constraint: {
                stiffness: 0.2,
                render: { visible: false }
            }
        });
        Matter.Composite.add(this.engine.world, mouseConstraint);
        this.render.mouse = mouse;

        // Custom gravity logic
        Matter.Events.on(this.engine, 'beforeUpdate', () => {
            const center = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
            this.bodies.forEach(body => {
                const force = {
                    x: (center.x - body.position.x) * 0.000005 * body.mass,
                    y: (center.y - body.position.y) * 0.000005 * body.mass
                };
                Matter.Body.applyForce(body, body.position, force);
            });
        });

        // Click detection for bodies
        Matter.Events.on(mouseConstraint, 'mousedown', (event) => {
            const body = event.source.body;
            if (body && body.eventId) {
                const evData = currentEvents.find(e => e.id === body.eventId);
                if (evData) window.editEvent(evData);
            }
        });

        Matter.Runner.run(this.runner, this.engine);
        Matter.Render.run(this.render);

        window.addEventListener('resize', () => {
            this.render.canvas.width = window.innerWidth;
            this.render.canvas.height = window.innerHeight;
        });
    }

    addEventNode(eventData) {
        if (this.bodies.has(eventData.id)) return;

        const x = Math.random() * window.innerWidth;
        const y = Math.random() * window.innerHeight;
        
        // Refined radius logic
        const radius = 55 + Math.random() * 15;
        
        const body = Matter.Bodies.circle(x, y, radius, {
            restitution: 0.8,
            friction: 0.05,
            render: {
                fillStyle: this.getEventColor(eventData),
                strokeStyle: 'rgba(255, 255, 255, 0.3)',
                lineWidth: 4,
                opacity: 0.85
            }
        });

        body.eventId = eventData.id;
        body.label = eventData.title;

        Matter.Composite.add(this.engine.world, body);
        this.bodies.set(eventData.id, body);

        // Professional spawn animation
        gsap.fromTo(body, { circleRadius: 0 }, { circleRadius: radius, duration: 0.8, ease: "back.out(1.7)" });
    }

    getEventColor(ev) {
        // Professional Palette: Cyan, Emerald, Lavender, Gold, Amber
        const colors = [
            'rgba(0, 242, 255, 0.4)', // Cyan
            'rgba(16, 185, 129, 0.4)', // Emerald
            'rgba(168, 85, 247, 0.4)', // Purple
            'rgba(252, 211, 77, 0.4)',  // Gold
            'rgba(244, 63, 94, 0.4)'    // Rose
        ];
        const day = new Date(ev.date).getDay();
        return colors[day % colors.length];
    }

    removeEventNode(eventId) {
        const body = this.bodies.get(eventId);
        if (body) {
            Matter.Composite.remove(this.engine.world, body);
            this.bodies.delete(eventId);
        }
    }

    updateEventNode(eventData) {
        const body = this.bodies.get(eventData.id);
        if (body) {
            body.render.fillStyle = this.getEventColor(eventData);
            // Pulse effect
            gsap.to(body.render, { opacity: 0.5, duration: 0.2, yoyo: true, repeat: 1 });
        }
    }

    syncWithList(events) {
        // IDs present in list
        const eventIds = new Set(events.map(e => e.id));
        
        // Remove bodies not in list
        this.bodies.forEach((body, id) => {
            if (!eventIds.has(id)) this.removeEventNode(id);
        });

        // Add/Update bodies
        events.forEach(ev => {
            if (this.bodies.has(ev.id)) {
                this.updateEventNode(ev);
            } else {
                this.addEventNode(ev);
            }
        });
    }
}

// Custom Render pass for titles
function setupTextOverlay(engine, render) {
    Matter.Events.on(render, 'afterRender', () => {
        const context = render.context;
        context.font = '600 12px Inter';
        context.fillStyle = '#fff';
        context.textAlign = 'center';
        
        // Add subtle text shadow for readability
        context.shadowBlur = 4;
        context.shadowColor = 'rgba(0,0,0,0.8)';

        engine.world.bodies.forEach(body => {
            if (body.label) {
                context.fillText(body.label.toUpperCase(), body.position.x, body.position.y + 5);
            }
        });
        
        // Reset shadow
        context.shadowBlur = 0;
    });
}

const gravity = new GravityEngine('gravity-canvas-container');
setupTextOverlay(gravity.engine, gravity.render);

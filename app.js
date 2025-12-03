var express = require('express');
var app = express();

// Set EJS as view engine
app.set('view engine', 'ejs');

// Serve static files from public folder
app.use('/public', express.static('public'));

// Middleware to parse form data
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Sample data for notices
var notices = [
    {
        id: 1,
        category: 'jobs',
        title: 'Experienced Farm Hand Seeking Work',
        description: 'Reliable and hardworking with 10 years experience. Skilled in livestock management.',
        author: 'John Smith',
        location: 'Hororata',
        date: '2 hours ago',
        badge: 'JOB WANTED',
        badgeColor: '#e3f2fd',
        badgeTextColor: '#1976d2'
    },
    {
        id: 2,
        category: 'services',
        title: 'Hororata Plumbing Services',
        description: 'Professional plumbing for residential and commercial properties. 20 years serving Hororata.',
        author: 'Maria Rodriguez',
        location: 'Hororata',
        date: '5 hours ago',
        badge: 'SERVICES',
        badgeColor: '#f3e5f5',
        badgeTextColor: '#7b1fa2'
    },
    {
        id: 3,
        category: 'lost-found',
        title: 'Lost: Brown Leather Wallet',
        description: 'Brown leather wallet with gold initials. Lost near Hororata Store on Main Road.',
        author: 'Sarah Mitchell',
        location: 'Hororata Store',
        date: '1 day ago',
        badge: 'LOST',
        badgeColor: '#ffebee',
        badgeTextColor: '#d32f2f'
    },
    {
        id: 4,
        category: 'garage-sales',
        title: 'Thompson Family Garage Sale',
        description: 'Furniture, toys, books & more! Saturday 8am-2pm. Quality items, great prices.',
        author: 'Jennifer Thompson',
        location: 'Church Street',
        date: '23 Nov',
        badge: 'GARAGE SALE',
        badgeColor: '#fce4ec',
        badgeTextColor: '#c2185b'
    },
    {
        id: 5,
        category: 'for-sale',
        title: 'Garden Tools & Equipment',
        description: 'Quality garden tools including spades, rakes, pruning shears. All in excellent condition.',
        author: 'David Chen',
        location: 'Hororata',
        date: '2 days ago',
        badge: 'FOR SALE',
        badgeColor: '#e8f5e9',
        badgeTextColor: '#388e3c'
    }
];

// Sample data for events
var events = [
    {
        day: '15',
        month: 'DEC',
        title: 'Hororata Community Hall Meeting',
        time: '7:00 PM',
        location: 'Community Hall',
        description: 'Discussing local updates and community projects. All residents welcome.'
    },
    {
        day: '20',
        month: 'DEC',
        title: 'Christmas Market Day',
        time: '9:00 AM',
        location: 'Hororata Domain',
        description: 'Annual Christmas market featuring local crafts, produce, and festive activities.'
    },
    {
        day: '05',
        month: 'JAN',
        title: 'New Year Community BBQ',
        time: '5:00 PM',
        location: 'Main Square',
        description: 'Join neighbours for a community BBQ to celebrate the new year.'
    }
];

// Routes
app.get('/', function (req, res) {
    res.render('home', { notices: notices, events: events });
});

app.get('/notices', function (req, res) {
    res.render('notices', { notices: notices });
});

app.get('/events', function (req, res) {
    res.render('events', { events: events });
});

app.get('/about', function (req, res) {
    res.render('about');
});

app.get('/contact', function (req, res) {
    res.render('contact');
});

app.get('/login', function (req, res) {
    res.render('login');
});

app.post('/login', function (req, res) {
    console.log('Login attempt:', req.body);
    res.send('Login functionality will be implemented with database');
});

app.get('/register', function (req, res) {
    res.send('<h1>Create Account</h1><p>Registration functionality coming soon!</p><a href="/">Back to Home</a>');
});

app.get('/forgot-password', function (req, res) {
    res.send('<h1>Forgot Password</h1><p>Password reset functionality coming soon!</p><a href="/login">Back to Login</a>');
});

// Start server
app.listen(3000);
console.log('Hororata Community Noticeboard is running on port 3000');
console.log('Open your browser and go to: http://localhost:3000');
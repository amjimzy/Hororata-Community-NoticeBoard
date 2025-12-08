var express = require('express');
var session = require('express-session');
var db = require('./dbConfig');
var app = express();

// Set EJS as view engine
app.set('view engine', 'ejs');

// Serve static files from public folder
app.use('/public', express.static('public'));

// Middleware to parse form data
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Session configuration
app.use(session({
    secret: 'hororata-secret-key-2024',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 3600000 } // 1 hour
}));

// Middleware to make user available in all templates
app.use(function(req, res, next) {
    res.locals.user = req.session.user || null;
    next();
});

// Sample data for notices (will use database later)
var notices = [
    {
        id: 1,
        category: 'jobs',
        title: 'Experienced Farm Hand Seeking Work',
        description: 'Reliable and hardworking with 10 years experience. Skilled in livestock management.',
        author: 'John Smith',
        author_id: 2,
        location: 'Hororata',
        date: '2 hours ago',
        badge: 'JOB WANTED'
    },
    {
        id: 2,
        category: 'services',
        title: 'Hororata Plumbing Services',
        description: 'Professional plumbing for residential and commercial properties. 20 years serving Hororata.',
        author: 'Maria Rodriguez',
        author_id: 3,
        location: 'Hororata',
        date: '5 hours ago',
        badge: 'SERVICES'
    },
    {
        id: 3,
        category: 'lost-found',
        title: 'Lost: Brown Leather Wallet',
        description: 'Brown leather wallet with gold initials. Lost near Hororata Store on Main Road.',
        author: 'Sarah Mitchell',
        author_id: 4,
        location: 'Hororata Store',
        date: '1 day ago',
        badge: 'LOST'
    },
    {
        id: 4,
        category: 'garage-sales',
        title: 'Thompson Family Garage Sale',
        description: 'Furniture, toys, books & more! Saturday 8am-2pm. Quality items, great prices.',
        author: 'Jennifer Thompson',
        author_id: 5,
        location: 'Church Street',
        date: '23 Nov',
        badge: 'GARAGE SALE'
    },
    {
        id: 5,
        category: 'for-sale',
        title: 'Garden Tools & Equipment',
        description: 'Quality garden tools including spades, rakes, pruning shears. All in excellent condition.',
        author: 'David Chen',
        author_id: 6,
        location: 'Hororata',
        date: '2 days ago',
        badge: 'FOR SALE'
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

// Middleware to check if user is logged in
function isLoggedIn(req, res, next) {
    if (req.session.user) {
        next();
    } else {
        res.redirect('/login');
    }
}

// Middleware to check if user is admin
function isAdmin(req, res, next) {
    if (req.session.user && req.session.user.role === 'admin') {
        next();
    } else {
        res.send('Access denied. Admin only.');
    }
}

// ============================================
// PUBLIC ROUTES (No login required)
// ============================================

// Home page
app.get('/', function (req, res) {
    res.render('home', { notices: notices, events: events });
});

// Notices page
app.get('/notices', function (req, res) {
    res.render('notices', { notices: notices });
});

// Events page
app.get('/events', function (req, res) {
    res.render('events', { events: events });
});

// About page
app.get('/about', function (req, res) {
    res.render('about');
});

// Contact page
app.get('/contact', function (req, res) {
    res.render('contact');
});

// ============================================
// AUTHENTICATION ROUTES
// ============================================

// Login - GET (show login form)
app.get('/login', function (req, res) {
    if (req.session.user) {
        res.redirect('/');
    } else {
        res.render('login', { error: null });
    }
});

// Login - POST (process login)
app.post('/login', function (req, res) {
    var email = req.body.email;
    var password = req.body.password;

    var query = 'SELECT * FROM users WHERE email = ?';
    
    db.query(query, [email], function(err, results) {
        if (err) {
            console.error(err);
            res.render('login', { error: 'Database error' });
            return;
        }

        if (results.length > 0) {
            var user = results[0];
            
            // Check password (NOTE: This is plain text for now, will add hashing later)
            if (user.password === password) {
                // Save user to session
                req.session.user = {
                id: user.id,
                name: user.name,
                email: user.email,
                address: user.address,
                role: user.role
};

                // Redirect based on role
                if (user.role === 'admin') {
                    res.redirect('/admin/dashboard');
                } else {
                    res.redirect('/');
                }
            } else {
                res.render('login', { error: 'Invalid email or password' });
            }
        } else {
            res.render('login', { error: 'Invalid email or password' });
        }
    });
});

// Logout
app.get('/logout', function (req, res) {
    req.session.destroy();
    res.redirect('/');
});

// Register - GET
app.get('/register', function (req, res) {
    res.render('register', { error: null });
});

// Register - POST
app.post('/register', function (req, res) {
    var name = req.body.name;
    var email = req.body.email;
    var address = req.body.address;
    var password = req.body.password;

    var query = 'INSERT INTO users (name, email, address, password, role) VALUES (?, ?, ?, ?, ?)';
    
    db.query(query, [name, email, address, password, 'user'], function(err, result) {
        if (err) {
            console.error(err);
            res.render('register', { error: 'Email already exists or database error' });
            return;
        }

        res.redirect('/login');
    });
});

// Forgot Password
app.get('/forgot-password', function (req, res) {
    res.send('<h1>Forgot Password</h1><p>Password reset functionality coming soon!</p><a href="/login">Back to Login</a>');
});

// ============================================
// PROTECTED ROUTES (Login required)
// ============================================

// User Profile
app.get('/profile', isLoggedIn, function (req, res) {
    res.render('profile');
});

// My Notices - Shows user's own notices
app.get('/my-notices', isLoggedIn, function (req, res) {
    // Filter notices by current user
    var userNotices = notices.filter(function(notice) {
        return notice.author_id === req.session.user.id;
    });
    
    res.render('my-notices', { notices: userNotices });
});

// ============================================
// ADMIN ROUTES (Admin only)
// ============================================

// Admin Dashboard
app.get('/admin/dashboard', isAdmin, function (req, res) {
    res.render('admin-dashboard', { notices: notices });
});

// ============================================
// START SERVER
// ============================================

app.listen(3000);
console.log('===============================================');
console.log('Hororata Community Noticeboard');
console.log('Server running on port 3000');
console.log('===============================================');
console.log('Open your browser: http://localhost:3000');
console.log('');
console.log('Test Accounts:');
console.log('Admin: admin@hororata.nz / admin123');
console.log('User:  john@hororata.nz / user123');
console.log('===============================================');
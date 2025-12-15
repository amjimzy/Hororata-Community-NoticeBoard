var express = require('express');
var session = require('express-session');
var multer = require('multer');
var path = require('path');
var db = require('./dbConfig');
var app = express();

// Set EJS as view engine
app.set('view engine', 'ejs');

// Serve static files from public folder
app.use('/public', express.static('public'));

// Middleware to parse form data
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Configure multer for image uploads
var storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, 'public/uploads/') // Upload to public/uploads folder
    },
    filename: function (req, file, cb) {
        // Create unique filename: timestamp-originalname
        var uniqueName = Date.now() + '-' + file.originalname;
        cb(null, uniqueName);
    }
});

// File filter - only accept images
var fileFilter = function (req, file, cb) {
    var allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif'];
    
    if (allowedTypes.includes(file.mimetype)) {
        cb(null, true);
    } else {
        cb(new Error('Only image files (JPEG, JPG, PNG, GIF) are allowed!'), false);
    }
};

var upload = multer({ 
    storage: storage,
    fileFilter: fileFilter,
    limits: { fileSize: 5 * 1024 * 1024 } // 5MB max file size
});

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

// Helper function to format date
function getTimeAgo(date) {
    var now = new Date();
    var created = new Date(date);
    var diff = Math.floor((now - created) / 1000); // seconds
    
    if (diff < 60) return 'Just now';
    if (diff < 3600) return Math.floor(diff / 60) + ' minutes ago';
    if (diff < 86400) return Math.floor(diff / 3600) + ' hours ago';
    if (diff < 604800) return Math.floor(diff / 86400) + ' days ago';
    return created.toLocaleDateString();
}

// Helper function to get first image from images array
function getFirstImage(notice) {
    if (notice.images) {
        try {
            var images = JSON.parse(notice.images);
            return images.length > 0 ? images[0] : null;
        } catch(e) {
            return null;
        }
    }
    // Fallback to old single image column
    return notice.image || null;
}

// ============================================
// PUBLIC ROUTES (No login required)
// ============================================

// Home page - Display latest notices and events from database
app.get('/', function (req, res) {
    var noticesQuery = 'SELECT n.*, u.name as author, u.address as location FROM notices n JOIN users u ON n.user_id = u.id WHERE n.status = "active" ORDER BY n.created_at DESC LIMIT 6';
    var eventsQuery = 'SELECT e.*, u.name as organizer FROM events e JOIN users u ON e.user_id = u.id WHERE e.status = "active" AND e.event_date >= CURDATE() ORDER BY e.event_date ASC LIMIT 3';
    
    db.query(noticesQuery, function(err, notices) {
        if (err) {
            console.error('Error fetching notices:', err);
            res.render('home', { notices: [], events: [] });
            return;
        }
        
        // Add time ago and first image for each notice
        notices = notices.map(function(notice) {
            notice.date = getTimeAgo(notice.created_at);
            notice.image = getFirstImage(notice);
            return notice;
        });
        
        db.query(eventsQuery, function(err, events) {
            if (err) {
                console.error('Error fetching events:', err);
                res.render('home', { notices: notices, events: [] });
                return;
            }
            
            // Format events
            events = events.map(function(event) {
                var date = new Date(event.event_date);
                event.day = date.getDate();
                event.month = date.toLocaleString('default', { month: 'short' }).toUpperCase();
                event.time = event.event_time.substring(0, 5); // HH:MM
                return event;
            });
            
            res.render('home', { notices: notices, events: events });
        });
    });
});

// Notices page - Display all notices
app.get('/notices', function (req, res) {
    var query = 'SELECT n.*, u.name as author, u.address as location FROM notices n JOIN users u ON n.user_id = u.id WHERE n.status = "active" ORDER BY n.created_at DESC';
    
    db.query(query, function(err, notices) {
        if (err) {
            console.error('Error fetching notices:', err);
            res.render('notices', { notices: [] });
            return;
        }
        
        notices = notices.map(function(notice) {
            notice.date = getTimeAgo(notice.created_at);
            notice.image = getFirstImage(notice);
            return notice;
        });
        
        res.render('notices', { notices: notices });
    });
});

// Notice Detail - View single notice with full details
app.get('/notice/:id', function (req, res) {
    var noticeId = req.params.id;
    
    var query = 'SELECT n.*, u.name as author, u.address as location FROM notices n JOIN users u ON n.user_id = u.id WHERE n.id = ? AND n.status = "active"';
    
    db.query(query, [noticeId], function(err, results) {
        if (err) {
            console.error('Error fetching notice:', err);
            res.redirect('/notices');
            return;
        }
        
        if (results.length === 0) {
            res.redirect('/notices');
            return;
        }
        
        var notice = results[0];
        notice.date = getTimeAgo(notice.created_at);
        
        res.render('notice-detail', { notice: notice });
    });
});

// Events page - Display all events
app.get('/events', function (req, res) {
    var query = 'SELECT e.*, u.name as organizer FROM events e JOIN users u ON e.user_id = u.id WHERE e.status = "active" AND e.event_date >= CURDATE() ORDER BY e.event_date ASC';
    
    db.query(query, function(err, events) {
        if (err) {
            console.error('Error fetching events:', err);
            res.render('events', { events: [] });
            return;
        }
        
        events = events.map(function(event) {
            var date = new Date(event.event_date);
            event.day = date.getDate();
            event.month = date.toLocaleString('default', { month: 'short' }).toUpperCase();
            event.time = event.event_time.substring(0, 5);
            return event;
        });
        
        res.render('events', { events: events });
    });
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

// Login - GET
app.get('/login', function (req, res) {
    if (req.session.user) {
        res.redirect('/');
    } else {
        res.render('login', { error: null });
    }
});

// Login - POST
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
            
            if (user.password === password) {
                req.session.user = {
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    address: user.address,
                    role: user.role
                };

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
    if (req.session.user) {
        res.redirect('/');
    } else {
        res.render('register', { error: null });
    }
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
            console.error('Registration error:', err);
            
            if (err.code === 'ER_DUP_ENTRY') {
                res.render('register', { error: 'This email is already registered.' });
            } else {
                res.render('register', { error: 'Registration failed. Please try again.' });
            }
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

// My Notices - Show user's own notices (with dynamic address from user profile)
app.get('/my-notices', isLoggedIn, function (req, res) {
    // Prevent browser caching
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    
    var query = 'SELECT n.*, u.name as author, u.address as location FROM notices n JOIN users u ON n.user_id = u.id WHERE n.user_id = ? ORDER BY n.created_at DESC';
    
    db.query(query, [req.session.user.id], function(err, notices) {
        if (err) {
            console.error('Error fetching user notices:', err);
            res.render('my-notices', { notices: [] });
            return;
        }
        
        notices = notices.map(function(notice) {
            notice.date = getTimeAgo(notice.created_at);
            notice.image = getFirstImage(notice);
            return notice;
        });
        
        res.render('my-notices', { notices: notices });
    });
});

// Post Notice - GET (show form)
app.get('/post-notice', isLoggedIn, function (req, res) {
    res.render('post-notice', { error: null, success: null });
});

// Post Notice - POST (submit form with MULTIPLE image uploads - up to 5)
app.post('/post-notice', isLoggedIn, upload.array('images', 5), function (req, res) {
    var category = req.body.category;
    var title = req.body.title;
    var description = req.body.description;
    
    // Handle multiple images - store as JSON array
    var imagePaths = [];
    if (req.files && req.files.length > 0) {
        imagePaths = req.files.map(function(file) {
            return '/public/uploads/' + file.filename;
        });
    }
    var imagesJSON = JSON.stringify(imagePaths);
    
    console.log('Images uploaded:', imagePaths.length, 'images');
    
    // Set badge based on category
    var badgeMap = {
        'jobs': 'JOB WANTED',
        'services': 'SERVICES',
        'for-sale': 'FOR SALE',
        'lost-found': 'LOST & FOUND',
        'garage-sales': 'GARAGE SALE'
    };
    var badge = badgeMap[category] || 'NOTICE';
    
    // INSERT with images JSON array
    var query = 'INSERT INTO notices (user_id, category, title, description, images, badge) VALUES (?, ?, ?, ?, ?, ?)';
    
    db.query(query, [req.session.user.id, category, title, description, imagesJSON, badge], function(err, result) {
        if (err) {
            console.error('Error posting notice:', err);
            res.render('post-notice', { error: 'Failed to post notice. Please try again.', success: null });
            return;
        }
        
        console.log('Notice posted successfully with', imagePaths.length, 'images.');
        res.render('post-notice', { error: null, success: 'Notice posted successfully!' });
    });
});

// Edit Notice - GET (show edit form) - WITH DYNAMIC ADDRESS
app.get('/edit-notice/:id', isLoggedIn, function (req, res) {
    var noticeId = req.params.id;
    var userId = req.session.user.id;
    var isAdmin = req.session.user.role === 'admin';
    
    // Join with users table to get current address
    var query = isAdmin ? 
        'SELECT n.*, u.address as location FROM notices n JOIN users u ON n.user_id = u.id WHERE n.id = ?' :
        'SELECT n.*, u.address as location FROM notices n JOIN users u ON n.user_id = u.id WHERE n.id = ? AND n.user_id = ?';
    
    var params = isAdmin ? [noticeId] : [noticeId, userId];
    
    db.query(query, params, function(err, results) {
        if (err) {
            console.error('Error fetching notice:', err);
            res.redirect('/my-notices');
            return;
        }
        
        if (results.length === 0) {
            res.redirect('/my-notices');
            return;
        }
        
        var notice = results[0];
        res.render('edit-notice', { notice: notice });
    });
});

// Edit Notice - POST (update notice with optional new images)
app.post('/edit-notice/:id', isLoggedIn, upload.array('images', 5), function (req, res) {
    var noticeId = req.params.id;
    var userId = req.session.user.id;
    var isAdmin = req.session.user.role === 'admin';
    
    console.log('========================================');
    console.log('EDIT NOTICE - Multiple Images');
    console.log('Notice ID:', noticeId);
    console.log('New Images:', req.files ? req.files.length : 0);
    console.log('========================================');
    
    var category = req.body.category;
    var title = req.body.title;
    var description = req.body.description;
    
    // Handle new images
    var newImagePaths = [];
    if (req.files && req.files.length > 0) {
        newImagePaths = req.files.map(function(file) {
            return '/public/uploads/' + file.filename;
        });
    }
    
    var badgeMap = {
        'jobs': 'JOB WANTED',
        'services': 'SERVICES',
        'for-sale': 'FOR SALE',
        'lost-found': 'LOST & FOUND',
        'garage-sales': 'GARAGE SALE'
    };
    var badge = badgeMap[category] || 'NOTICE';
    
    var checkQuery = isAdmin ? 
        'SELECT * FROM notices WHERE id = ?' :
        'SELECT * FROM notices WHERE id = ? AND user_id = ?';
    
    var checkParams = isAdmin ? [noticeId] : [noticeId, userId];
    
    db.query(checkQuery, checkParams, function(err, checkResults) {
        if (err || checkResults.length === 0) {
            console.error('Error checking notice:', err);
            res.redirect('/my-notices');
            return;
        }
        
        // If new images uploaded, use them; otherwise keep old images
        var imagePaths = newImagePaths;
        if (newImagePaths.length === 0 && checkResults[0].images) {
            try {
                imagePaths = JSON.parse(checkResults[0].images);
            } catch(e) {
                imagePaths = [];
            }
        }
        var imagesJSON = JSON.stringify(imagePaths);
        
        console.log('Final images count:', imagePaths.length);
        
        // Update with images
        var updateQuery = 'UPDATE notices SET category = ?, title = ?, description = ?, images = ?, badge = ? WHERE id = ?';
        var updateParams = [category, title, description, imagesJSON, badge, noticeId];
        
        db.query(updateQuery, updateParams, function(err, result) {
            if (err) {
                console.error('ERROR updating notice:', err);
                res.redirect('/my-notices');
                return;
            }
            
            console.log('Notice updated successfully with', imagePaths.length, 'images');
            console.log('========================================\n');
            res.redirect('/my-notices');
        });
    });
});

// Delete Notice
app.post('/delete-notice/:id', isLoggedIn, function (req, res) {
    var noticeId = req.params.id;
    var userId = req.session.user.id;
    var isAdmin = req.session.user.role === 'admin';
    
    console.log('DELETE NOTICE - ID:', noticeId, 'User:', userId);
    
    var query = isAdmin ? 
        'DELETE FROM notices WHERE id = ?' :
        'DELETE FROM notices WHERE id = ? AND user_id = ?';
    
    var params = isAdmin ? [noticeId] : [noticeId, userId];
    
    db.query(query, params, function(err, result) {
        if (err) {
            console.error('Error deleting notice:', err);
        } else {
            console.log('Delete result - Affected rows:', result.affectedRows);
        }
        res.redirect('/my-notices');
    });
});

// ============================================
// ADMIN ROUTES (Admin only)
// ============================================

// Admin Dashboard - WITH DYNAMIC ADDRESS
app.get('/admin/dashboard', isAdmin, function (req, res) {
    var noticesQuery = 'SELECT n.*, u.name as author, u.address as location FROM notices n JOIN users u ON n.user_id = u.id ORDER BY n.created_at DESC';
    
    db.query(noticesQuery, function(err, notices) {
        if (err) {
            console.error('Error fetching notices:', err);
            res.render('admin-dashboard', { notices: [] });
            return;
        }
        
        notices = notices.map(function(notice) {
            notice.date = getTimeAgo(notice.created_at);
            notice.image = getFirstImage(notice);
            return notice;
        });
        
        res.render('admin-dashboard', { notices: notices });
    });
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
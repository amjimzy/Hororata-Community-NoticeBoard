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
        cb(null, 'public/uploads/')
    },
    filename: function (req, file, cb) {
        var uniqueName = Date.now() + '-' + file.originalname;
        cb(null, uniqueName);
    }
});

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
    limits: { fileSize: 5 * 1024 * 1024 }
});

// Session configuration
app.use(session({
    secret: 'hororata-secret-key-2024',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 3600000 }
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
    var diff = Math.floor((now - created) / 1000);
    
    if (diff < 60) return 'Just now';
    if (diff < 3600) return Math.floor(diff / 60) + ' minutes ago';
    if (diff < 86400) return Math.floor(diff / 3600) + ' hours ago';
    if (diff < 604800) return Math.floor(diff / 86400) + ' days ago';
    return created.toLocaleDateString();
}

// Helper function to get images array from notice
function getImagesArray(notice) {
    var images = [];
    
    if (notice.images) {
        try {
            var parsed = typeof notice.images === 'string' ? JSON.parse(notice.images) : notice.images;
            if (Array.isArray(parsed) && parsed.length > 0) {
                images = parsed.filter(function(img) { return img && img.trim(); });
            }
        } catch(e) {
            console.error('Error parsing images for notice', notice.id, ':', e.message);
        }
    }
    
    // Fallback to old single image column
    if (images.length === 0 && notice.image) {
        images = [notice.image];
    }
    
    return images;
}

// Helper function to get first image
function getFirstImage(notice) {
    var images = getImagesArray(notice);
    return images.length > 0 ? images[0] : null;
}

// ============================================
// PUBLIC ROUTES
// ============================================

app.get('/', function (req, res) {
    var noticesQuery = 'SELECT n.*, u.name as author, u.address as location FROM notices n JOIN users u ON n.user_id = u.id WHERE n.status = "active" ORDER BY n.created_at DESC LIMIT 6';
    var eventsQuery = 'SELECT e.*, u.name as organizer FROM events e JOIN users u ON e.user_id = u.id WHERE e.status = "active" AND e.event_date >= CURDATE() ORDER BY e.event_date ASC LIMIT 3';
    
    db.query(noticesQuery, function(err, notices) {
        if (err) {
            console.error('Error fetching notices:', err);
            res.render('home', { notices: [], events: [] });
            return;
        }
        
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
            
            events = events.map(function(event) {
                var date = new Date(event.event_date);
                event.day = date.getDate();
                event.month = date.toLocaleString('default', { month: 'short' }).toUpperCase();
                event.time = event.event_time.substring(0, 5);
                return event;
            });
            
            res.render('home', { notices: notices, events: events });
        });
    });
});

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

app.get('/about', function (req, res) {
    res.render('about');
});

app.get('/contact', function (req, res) {
    res.render('contact');
});

// ============================================
// AUTHENTICATION ROUTES
// ============================================

app.get('/login', function (req, res) {
    if (req.session.user) {
        res.redirect('/');
    } else {
        res.render('login', { error: null });
    }
});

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

app.get('/logout', function (req, res) {
    req.session.destroy();
    res.redirect('/');
});

app.get('/register', function (req, res) {
    if (req.session.user) {
        res.redirect('/');
    } else {
        res.render('register', { error: null });
    }
});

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

app.get('/forgot-password', function (req, res) {
    res.send('<h1>Forgot Password</h1><p>Password reset functionality coming soon!</p><a href="/login">Back to Login</a>');
});

// ============================================
// PROTECTED ROUTES
// ============================================

app.get('/profile', isLoggedIn, function (req, res) {
    res.render('profile');
});

app.get('/my-notices', isLoggedIn, function (req, res) {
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

app.get('/post-notice', isLoggedIn, function (req, res) {
    res.render('post-notice', { error: null, success: null });
});

app.post('/post-notice', isLoggedIn, upload.array('images', 5), function (req, res) {
    var category = req.body.category;
    var title = req.body.title;
    var description = req.body.description;
    
    var imagePaths = [];
    if (req.files && req.files.length > 0) {
        imagePaths = req.files.map(function(file) {
            return '/public/uploads/' + file.filename;
        });
    }
    
    var imagesJSON = JSON.stringify(imagePaths);
    
    var badgeMap = {
        'jobs': 'JOB WANTED',
        'services': 'SERVICES',
        'for-sale': 'FOR SALE',
        'lost-found': 'LOST & FOUND',
        'garage-sales': 'GARAGE SALE'
    };
    var badge = badgeMap[category] || 'NOTICE';
    
    var query = 'INSERT INTO notices (user_id, category, title, description, images, badge) VALUES (?, ?, ?, ?, ?, ?)';
    
    db.query(query, [req.session.user.id, category, title, description, imagesJSON, badge], function(err, result) {
        if (err) {
            console.error('Error posting notice:', err);
            res.render('post-notice', { error: 'Failed to post notice. Please try again.', success: null });
            return;
        }
        
        console.log('Notice posted successfully - ID:', result.insertId, '- Images:', imagePaths.length);
        res.render('post-notice', { error: null, success: 'Notice posted successfully!' });
    });
});

app.get('/edit-notice/:id', isLoggedIn, function (req, res) {
    var noticeId = req.params.id;
    var userId = req.session.user.id;
    var isAdmin = req.session.user.role === 'admin';
    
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

app.post('/edit-notice/:id', isLoggedIn, upload.array('newImages', 5), function (req, res) {
    var noticeId = req.params.id;
    var userId = req.session.user.id;
    var isAdmin = req.session.user.role === 'admin';
    
    var category = req.body.category;
    var title = req.body.title;
    var description = req.body.description;
    var keepImagesJSON = req.body.keepImages || '[]';
    
    // Parse images to keep
    var keepImages = [];
    try {
        keepImages = JSON.parse(keepImagesJSON);
    } catch(e) {
        console.error('Error parsing keepImages:', e);
        keepImages = [];
    }
    
    // Get new uploaded images
    var newImagePaths = [];
    if (req.files && req.files.length > 0) {
        newImagePaths = req.files.map(function(file) {
            return '/public/uploads/' + file.filename;
        });
    }
    
    // Combine: kept images + new images
    var finalImages = keepImages.concat(newImagePaths);
    
    // Enforce 5 image limit
    if (finalImages.length > 5) {
        finalImages = finalImages.slice(0, 5);
    }
    
    var imagesJSON = JSON.stringify(finalImages);
    
    console.log('Edit Notice #' + noticeId + ': Kept=' + keepImages.length + ', New=' + newImagePaths.length + ', Total=' + finalImages.length);
    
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
        
        var updateQuery = 'UPDATE notices SET category = ?, title = ?, description = ?, images = ?, badge = ? WHERE id = ?';
        var updateParams = [category, title, description, imagesJSON, badge, noticeId];
        
        db.query(updateQuery, updateParams, function(err, result) {
            if (err) {
                console.error('Error updating notice:', err);
                res.redirect('/my-notices');
                return;
            }
            
            console.log('Notice updated successfully - ID:', noticeId);
            res.redirect('/my-notices');
        });
    });
});

app.post('/delete-notice/:id', isLoggedIn, function (req, res) {
    var noticeId = req.params.id;
    var userId = req.session.user.id;
    var isAdmin = req.session.user.role === 'admin';
    
    var query = isAdmin ? 
        'DELETE FROM notices WHERE id = ?' :
        'DELETE FROM notices WHERE id = ? AND user_id = ?';
    
    var params = isAdmin ? [noticeId] : [noticeId, userId];
    
    db.query(query, params, function(err, result) {
        if (err) {
            console.error('Error deleting notice:', err);
        } else {
            console.log('Notice deleted - ID:', noticeId);
        }
        res.redirect('/my-notices');
    });
});

// ============================================
// ADMIN ROUTES
// ============================================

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
console.log('===============================================');
console.log('Server running on http://localhost:3000');

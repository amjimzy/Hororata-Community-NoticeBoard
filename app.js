// ============================================
// DEPENDENCIES AND SETUP
// ============================================

var express = require('express');           // Web framework for Node.js
var session = require('express-session');   // Session management for user login
var multer = require('multer');             // Handles file uploads (images)
var path = require('path');                 // Node.js path utilities
var db = require('./dbConfig');             // Database connection configuration
var app = express();                        // Initialize Express application

// ============================================
// VIEW ENGINE CONFIGURATION
// ============================================

// Set EJS as the template engine for rendering HTML views
app.set('view engine', 'ejs');

// ============================================
// STATIC FILES AND MIDDLEWARE
// ============================================

// Serve static files (images, CSS, JS) from the 'public' folder
// Example: /public/css/styles.css becomes accessible at http://localhost:3000/public/css/styles.css
app.use('/public', express.static('public'));

// Parse incoming JSON data in request body
app.use(express.json());

// Parse URL-encoded form data (from HTML forms)
app.use(express.urlencoded({ extended: true }));

// ============================================
// MULTER CONFIGURATION FOR IMAGE UPLOADS
// ============================================

// Configure where and how to store uploaded images
var storage = multer.diskStorage({
    // Set the destination folder for uploads
    destination: function (req, file, cb) {
        cb(null, 'public/uploads/')  // Files saved to public/uploads/
    },
    // Create unique filename using timestamp + original name
    filename: function (req, file, cb) {
        var uniqueName = Date.now() + '-' + file.originalname;
        cb(null, uniqueName);  // Example: 1703001234567-photo.jpg
    }
});

// Filter to only accept image files
var fileFilter = function (req, file, cb) {
    // Array of allowed MIME types
    var allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif'];
    
    // Check if uploaded file type is in allowed list
    if (allowedTypes.includes(file.mimetype)) {
        cb(null, true);  // Accept the file
    } else {
        cb(new Error('Only image files (JPEG, JPG, PNG, GIF) are allowed!'), false);  // Reject
    }
};

// Create multer upload instance with configuration
var upload = multer({ 
    storage: storage,              // Use custom storage configuration
    fileFilter: fileFilter,        // Use file type filter
    limits: { fileSize: 5 * 1024 * 1024 }  // Max file size: 5MB
});

// ============================================
// SESSION CONFIGURATION
// ============================================

// Configure session management for user authentication
app.use(session({
    secret: 'hororata-secret-key-2024',  // Secret key to sign session cookie
    resave: false,                        // Don't save session if unmodified
    saveUninitialized: false,             // Don't create session until something stored
    cookie: { maxAge: 3600000 }           // Session expires after 1 hour (in milliseconds)
}));

// ============================================
// GLOBAL MIDDLEWARE
// ============================================

// Make user data available in all EJS templates
// This allows us to check if user is logged in from any view
app.use(function(req, res, next) {
    res.locals.user = req.session.user || null;  // Set user or null if not logged in
    next();  // Continue to next middleware
});

// ============================================
// AUTHENTICATION MIDDLEWARE
// ============================================

// Middleware to check if user is logged in
// Use this on routes that require authentication
function isLoggedIn(req, res, next) {
    if (req.session.user) {
        next();  // User is logged in, proceed to route
    } else {
        res.redirect('/login');  // Not logged in, redirect to login page
    }
}

// Middleware to check if user is an admin
// Use this on admin-only routes
function isAdmin(req, res, next) {
    if (req.session.user && req.session.user.role === 'admin') {
        next();  // User is admin, proceed
    } else {
        res.send('Access denied. Admin only.');  // Not admin, deny access
    }
}

// ============================================
// HELPER FUNCTIONS
// ============================================

// Convert database timestamp to human-readable format
// Example: "2 hours ago", "3 days ago"
function getTimeAgo(date) {
    var now = new Date();
    var created = new Date(date);
    var diff = Math.floor((now - created) / 1000);  // Difference in seconds
    
    if (diff < 60) return 'Just now';
    if (diff < 3600) return Math.floor(diff / 60) + ' minutes ago';
    if (diff < 86400) return Math.floor(diff / 3600) + ' hours ago';
    if (diff < 604800) return Math.floor(diff / 86400) + ' days ago';
    return created.toLocaleDateString();  // If older than a week, show date
}

// Parse and return array of images from notice object
// Images are stored as JSON string in database: '["img1.jpg", "img2.jpg"]'
function getImagesArray(notice) {
    var images = [];
    
    if (notice.images) {
        try {
            // Parse JSON string to array
            var parsed = typeof notice.images === 'string' ? JSON.parse(notice.images) : notice.images;
            // Filter out empty strings
            if (Array.isArray(parsed) && parsed.length > 0) {
                images = parsed.filter(function(img) { return img && img.trim(); });
            }
        } catch(e) {
            console.error('Error parsing images for notice', notice.id, ':', e.message);
        }
    }
    
    // Fallback: if no images in new format, check old single image column
    if (images.length === 0 && notice.image) {
        images = [notice.image];
    }
    
    return images;
}

// Get the first image from a notice (for thumbnails/preview)
function getFirstImage(notice) {
    var images = getImagesArray(notice);
    return images.length > 0 ? images[0] : null;
}

// ============================================
// PUBLIC ROUTES (No login required)
// ============================================

// HOME PAGE - Display latest notices and upcoming events
app.get('/', function (req, res) {
    // SQL query to get 6 most recent active notices with author info
    var noticesQuery = 'SELECT n.*, u.name as author, u.address as location FROM notices n JOIN users u ON n.user_id = u.id WHERE n.status = "active" ORDER BY n.created_at DESC LIMIT 6';
    
    // SQL query to get 3 upcoming events
    var eventsQuery = 'SELECT e.*, u.name as organizer FROM events e JOIN users u ON e.user_id = u.id WHERE e.status = "active" AND e.event_date >= CURDATE() ORDER BY e.event_date ASC LIMIT 3';
    
    // Fetch notices from database
    db.query(noticesQuery, function(err, notices) {
        if (err) {
            console.error('Error fetching notices:', err);
            res.render('home', { notices: [], events: [] });
            return;
        }
        
        // Process each notice: add time ago and first image
        notices = notices.map(function(notice) {
            notice.date = getTimeAgo(notice.created_at);
            notice.image = getFirstImage(notice);
            return notice;
        });
        
        // Fetch events from database
        db.query(eventsQuery, function(err, events) {
            if (err) {
                console.error('Error fetching events:', err);
                res.render('home', { notices: notices, events: [] });
                return;
            }
            
            // Format event dates for display
            events = events.map(function(event) {
                var date = new Date(event.event_date);
                event.day = date.getDate();                                                           // Day number (15)
                event.month = date.toLocaleString('default', { month: 'short' }).toUpperCase();     // Month (DEC)
                event.time = event.event_time.substring(0, 5);                                       // Time (14:30)
                return event;
            });
            
            // Render home page with notices and events
            res.render('home', { notices: notices, events: events });
        });
    });
});

// NOTICES PAGE - Display all notices
app.get('/notices', function (req, res) {
    // Get all active notices with author information
    var query = 'SELECT n.*, u.name as author, u.address as location FROM notices n JOIN users u ON n.user_id = u.id WHERE n.status = "active" ORDER BY n.created_at DESC';
    
    db.query(query, function(err, notices) {
        if (err) {
            console.error('Error fetching notices:', err);
            res.render('notices', { notices: [] });
            return;
        }
        
        // Add formatted date and first image to each notice
        notices = notices.map(function(notice) {
            notice.date = getTimeAgo(notice.created_at);
            notice.image = getFirstImage(notice);
            return notice;
        });
        
        // Render notices page
        res.render('notices', { notices: notices });
    });
});

// NOTICE DETAIL PAGE - View single notice with all details and image carousel
app.get('/notice/:id', function (req, res) {
    var noticeId = req.params.id;  // Get notice ID from URL parameter
    
    // Query single notice by ID with author info
    var query = 'SELECT n.*, u.name as author, u.address as location FROM notices n JOIN users u ON n.user_id = u.id WHERE n.id = ? AND n.status = "active"';
    
    db.query(query, [noticeId], function(err, results) {
        if (err) {
            console.error('Error fetching notice:', err);
            res.redirect('/notices');
            return;
        }
        
        // If notice not found, redirect to notices list
        if (results.length === 0) {
            res.redirect('/notices');
            return;
        }
        
        // Get the notice and add formatted date
        var notice = results[0];
        notice.date = getTimeAgo(notice.created_at);
        
        // Render notice detail page with carousel
        res.render('notice-detail', { notice: notice });
    });
});

// EVENTS PAGE - Display all upcoming events
app.get('/events', function (req, res) {
    // Get events from today onwards
    var query = 'SELECT e.*, u.name as organizer FROM events e JOIN users u ON e.user_id = u.id WHERE e.status = "active" AND e.event_date >= CURDATE() ORDER BY e.event_date ASC';
    
    db.query(query, function(err, events) {
        if (err) {
            console.error('Error fetching events:', err);
            res.render('events', { events: [] });
            return;
        }
        
        // Format date and time for each event
        events = events.map(function(event) {
            var date = new Date(event.event_date);
            event.day = date.getDate();
            event.month = date.toLocaleString('default', { month: 'short' }).toUpperCase();
            event.time = event.event_time.substring(0, 5);
            return event;
        });
        
        // Render events page
        res.render('events', { events: events });
    });
});

// ABOUT PAGE - Information about the noticeboard
app.get('/about', function (req, res) {
    res.render('about');
});

// CONTACT PAGE - Contact information
app.get('/contact', function (req, res) {
    res.render('contact');
});

// ============================================
// AUTHENTICATION ROUTES
// ============================================

// LOGIN PAGE - GET (Display login form)
app.get('/login', function (req, res) {
    // If already logged in, redirect to home
    if (req.session.user) {
        res.redirect('/');
    } else {
        res.render('login', { error: null });  // Show login form
    }
});

// LOGIN - POST (Process login form submission)
app.post('/login', function (req, res) {
    var email = req.body.email;        // Get email from form
    var password = req.body.password;  // Get password from form
    
    // Find user by email
    var query = 'SELECT * FROM users WHERE email = ?';
    
    db.query(query, [email], function(err, results) {
        if (err) {
            console.error(err);
            res.render('login', { error: 'Database error' });
            return;
        }

        // Check if user exists
        if (results.length > 0) {
            var user = results[0];
            
            // Verify password (NOTE: In production, use bcrypt for password hashing!)
            if (user.password === password) {
                // Store user info in session
                req.session.user = {
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    address: user.address,
                    role: user.role
                };

                // Redirect based on role
                if (user.role === 'admin') {
                    res.redirect('/admin/dashboard');  // Admin goes to dashboard
                } else {
                    res.redirect('/');                  // Regular user goes to home
                }
            } else {
                res.render('login', { error: 'Invalid email or password' });
            }
        } else {
            res.render('login', { error: 'Invalid email or password' });
        }
    });
});

// LOGOUT - Destroy session and redirect to home
app.get('/logout', function (req, res) {
    req.session.destroy();  // Clear session data
    res.redirect('/');
});

// REGISTER PAGE - GET (Display registration form)
app.get('/register', function (req, res) {
    // If already logged in, redirect to home
    if (req.session.user) {
        res.redirect('/');
    } else {
        res.render('register', { error: null });
    }
});

// REGISTER - POST (Process registration form)
app.post('/register', function (req, res) {
    var name = req.body.name;
    var email = req.body.email;
    var address = req.body.address;
    var password = req.body.password;
    
    // Insert new user into database (role defaults to 'user')
    var query = 'INSERT INTO users (name, email, address, password, role) VALUES (?, ?, ?, ?, ?)';
    
    db.query(query, [name, email, address, password, 'user'], function(err, result) {
        if (err) {
            console.error('Registration error:', err);
            
            // Check if email already exists (duplicate entry error)
            if (err.code === 'ER_DUP_ENTRY') {
                res.render('register', { error: 'This email is already registered.' });
            } else {
                res.render('register', { error: 'Registration failed. Please try again.' });
            }
            return;
        }

        // Registration successful, redirect to login
        res.redirect('/login');
    });
});

// FORGOT PASSWORD - Placeholder for future implementation
app.get('/forgot-password', function (req, res) {
    res.send('<h1>Forgot Password</h1><p>Password reset functionality coming soon!</p><a href="/login">Back to Login</a>');
});

// ============================================
// PROTECTED ROUTES (Login required)
// ============================================

// USER PROFILE PAGE - Show user's account information
app.get('/profile', isLoggedIn, function (req, res) {
    res.render('profile');  // User data available via res.locals.user
});

// MY NOTICES PAGE - Show user's own notices
app.get('/my-notices', isLoggedIn, function (req, res) {
    // Prevent browser from caching this page (always fetch fresh data)
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    
    // Get all notices posted by current user
    var query = 'SELECT n.*, u.name as author, u.address as location FROM notices n JOIN users u ON n.user_id = u.id WHERE n.user_id = ? ORDER BY n.created_at DESC';
    
    db.query(query, [req.session.user.id], function(err, notices) {
        if (err) {
            console.error('Error fetching user notices:', err);
            res.render('my-notices', { notices: [] });
            return;
        }
        
        // Add formatted date and first image to each notice
        notices = notices.map(function(notice) {
            notice.date = getTimeAgo(notice.created_at);
            notice.image = getFirstImage(notice);
            return notice;
        });
        
        res.render('my-notices', { notices: notices });
    });
});

// POST NOTICE PAGE - GET (Show form to post new notice)
app.get('/post-notice', isLoggedIn, function (req, res) {
    res.render('post-notice', { error: null, success: null });
});

// POST NOTICE - POST (Handle form submission with multiple images)
app.post('/post-notice', isLoggedIn, upload.array('images', 5), function (req, res) {
    var category = req.body.category;
    var title = req.body.title;
    var description = req.body.description;
    
    // Process uploaded images (up to 5)
    var imagePaths = [];
    if (req.files && req.files.length > 0) {
        // Create array of image paths
        imagePaths = req.files.map(function(file) {
            return '/public/uploads/' + file.filename;
        });
    }
    
    // Convert array to JSON string for database storage
    var imagesJSON = JSON.stringify(imagePaths);
    
    // Map category to display badge
    var badgeMap = {
        'jobs': 'JOB WANTED',
        'services': 'SERVICES',
        'for-sale': 'FOR SALE',
        'lost-found': 'LOST & FOUND',
        'garage-sales': 'GARAGE SALE'
    };
    var badge = badgeMap[category] || 'NOTICE';
    
    // Insert notice into database
    var query = 'INSERT INTO notices (user_id, category, title, description, images, badge) VALUES (?, ?, ?, ?, ?, ?)';
    
    db.query(query, [req.session.user.id, category, title, description, imagesJSON, badge], function(err, result) {
        if (err) {
            console.error('Error posting notice:', err);
            res.render('post-notice', { error: 'Failed to post notice. Please try again.', success: null });
            return;
        }
        
        // Success! Log and show success message
        console.log('Notice posted successfully - ID:', result.insertId, '- Images:', imagePaths.length);
        res.render('post-notice', { error: null, success: 'Notice posted successfully!' });
    });
});

// EDIT NOTICE PAGE - GET (Show form to edit existing notice)
app.get('/edit-notice/:id', isLoggedIn, function (req, res) {
    var noticeId = req.params.id;
    var userId = req.session.user.id;
    var isAdmin = req.session.user.role === 'admin';
    
    // Query depends on user role: admin can edit any notice, users only their own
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
        
        // If notice not found or user doesn't own it, redirect
        if (results.length === 0) {
            res.redirect('/my-notices');
            return;
        }
        
        var notice = results[0];
        res.render('edit-notice', { notice: notice });
    });
});

// EDIT NOTICE - POST (Handle form submission with image management)
// Users can: keep existing images, delete images, add new images
app.post('/edit-notice/:id', isLoggedIn, upload.array('newImages', 5), function (req, res) {
    var noticeId = req.params.id;
    var userId = req.session.user.id;
    var isAdmin = req.session.user.role === 'admin';
    
    var category = req.body.category;
    var title = req.body.title;
    var description = req.body.description;
    var keepImagesJSON = req.body.keepImages || '[]';  // Images user wants to keep (from form hidden field)
    
    // Parse the JSON string of images to keep
    var keepImages = [];
    try {
        keepImages = JSON.parse(keepImagesJSON);
    } catch(e) {
        console.error('Error parsing keepImages:', e);
        keepImages = [];
    }
    
    // Get newly uploaded images
    var newImagePaths = [];
    if (req.files && req.files.length > 0) {
        newImagePaths = req.files.map(function(file) {
            return '/public/uploads/' + file.filename;
        });
    }
    
    // Combine: kept images + new images
    var finalImages = keepImages.concat(newImagePaths);
    
    // Enforce maximum of 5 images
    if (finalImages.length > 5) {
        finalImages = finalImages.slice(0, 5);
    }
    
    // Convert final array to JSON for database
    var imagesJSON = JSON.stringify(finalImages);
    
    console.log('Edit Notice #' + noticeId + ': Kept=' + keepImages.length + ', New=' + newImagePaths.length + ', Total=' + finalImages.length);
    
    // Map category to badge
    var badgeMap = {
        'jobs': 'JOB WANTED',
        'services': 'SERVICES',
        'for-sale': 'FOR SALE',
        'lost-found': 'LOST & FOUND',
        'garage-sales': 'GARAGE SALE'
    };
    var badge = badgeMap[category] || 'NOTICE';
    
    // Check if user has permission to edit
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
        
        // Update the notice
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

// DELETE NOTICE - POST (Remove notice from database)
app.post('/delete-notice/:id', isLoggedIn, function (req, res) {
    var noticeId = req.params.id;
    var userId = req.session.user.id;
    var isAdmin = req.session.user.role === 'admin';
    
    // Admin can delete any notice, users only their own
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
// ADMIN ROUTES (Admin only)
// ============================================

// ADMIN DASHBOARD - View and manage all notices
app.get('/admin/dashboard', isAdmin, function (req, res) {
    // Get all notices (regardless of user)
    var noticesQuery = 'SELECT n.*, u.name as author, u.address as location FROM notices n JOIN users u ON n.user_id = u.id ORDER BY n.created_at DESC';
    
    db.query(noticesQuery, function(err, notices) {
        if (err) {
            console.error('Error fetching notices:', err);
            res.render('admin-dashboard', { notices: [] });
            return;
        }
        
        // Add formatted date and first image to each notice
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

// Start the Express server on port 3000
app.listen(3000);
console.log('===============================================');
console.log('🏘️  Hororata Community Noticeboard');
console.log('===============================================');
console.log('✅ Server running on http://localhost:3000');
console.log('📸 Multiple images: ENABLED (up to 5 per notice)');
console.log('✏️  Image management: DELETE, ADD, REPLACE');
console.log('===============================================');
// Hororata Community Noticeboard - Main Server File
// This application allows users to post and view community notices

// ============================================
// SETUP - Load required modules and initialize Express
// ============================================
var express = require('express');           // Web framework
var session = require('express-session');   // Session management for login
var multer = require('multer');             // Handle file uploads
var bcrypt = require('bcrypt');             // Password hashing
var db = require('./dbConfig');             // Database connection
var app = express();                        // Create Express app


// Configure Express settings
app.set('view engine', 'ejs');                          // Use EJS for HTML templates
app.use('/public', express.static('public'));           // Serve static files (CSS, images)
app.use(express.json());                                // Parse JSON data
app.use(express.urlencoded({ extended: true }));       // Parse form data

// ============================================
// IMAGE UPLOAD CONFIGURATION
// Configure multer to handle image uploads (up to 5 images, 5MB each)
// Images are stored in the public/uploads directory with unique filenames
// Only allow JPEG, PNG, GIF formats for security and consistency
// Multer configuration for handling image uploads
// - Storage: Save files to disk with unique names
// - File Filter: Only allow specific image formats
// - Limits: Restrict file size to 5MB per image
// ============================================
var upload = multer({
    storage: multer.diskStorage({
        destination: function (req, file, cb) { cb(null, 'public/uploads/') },
        filename: function (req, file, cb) { cb(null, Date.now() + '-' + file.originalname) } 
    }),
    fileFilter: function (req, file, cb) {
        var allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif'];
        cb(null, allowed.includes(file.mimetype));
    },
    limits: { fileSize: 5 * 1024 * 1024 }
});

// ============================================
// SESSION & MIDDLEWARE
// Configure session management for user authentication
// ============================================

app.use(session({
    secret: 'hororata-secret-key-2025',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 3600000 }
}));

app.use(function(req, res, next) {
    res.locals.user = req.session.user || null;
    next();
});

function isLoggedIn(req, res, next) {
    req.session.user ? next() : res.redirect('/login');
}

function isAdmin(req, res, next) {
    (req.session.user && req.session.user.role === 'admin') ? next() : res.send('Access denied.');
}

// ============================================
// HELPER FUNCTIONS
// ============================================

function getTimeAgo(date) {
    var diff = Math.floor((new Date() - new Date(date)) / 1000);
    if (diff < 60) return 'Just now';
    if (diff < 3600) return Math.floor(diff / 60) + ' minutes ago';
    if (diff < 86400) return Math.floor(diff / 3600) + ' hours ago';
    if (diff < 604800) return Math.floor(diff / 86400) + ' days ago';
    return new Date(date).toLocaleDateString();
}

function getImagesArray(notice) {
    var images = [];
    if (notice.images) {
        try {
            var parsed = typeof notice.images === 'string' ? JSON.parse(notice.images) : notice.images;
            if (Array.isArray(parsed)) images = parsed.filter(function(img) { return img && img.trim(); });
        } catch(e) {}
    }
    if (images.length === 0 && notice.image) images = [notice.image];
    return images;
}

function getFirstImage(notice) {
    var images = getImagesArray(notice);
    return images.length > 0 ? images[0] : null;
}

function formatNotice(notice) {
    notice.date = getTimeAgo(notice.created_at);
    notice.image = getFirstImage(notice);
    return notice;
}

function formatEvent(event) {
    var date = new Date(event.event_date);
    event.day = date.getDate();
    event.month = date.toLocaleString('default', { month: 'short' }).toUpperCase();
    event.year = date.getFullYear();
    event.time = event.event_time.substring(0, 5);
    event.endTime = event.event_end_time ? event.event_end_time.substring(0, 5) : null;
    return event;
}

function getBadge(category) {
    var badges = {
        'jobs': 'JOB WANTED',
        'services': 'SERVICES',
        'for-sale': 'FOR SALE',
        'lost-found': 'LOST & FOUND',
        'garage-sales': 'GARAGE SALE'
    };
    return badges[category] || 'NOTICE';
}

// ============================================
// PUBLIC ROUTES
// ============================================

app.get('/', function (req, res) {
    db.query('SELECT n.*, u.name as author, u.address as location FROM notices n JOIN users u ON n.user_id = u.id WHERE n.status = "active" ORDER BY n.created_at DESC LIMIT 6', function(err, notices) {
        if (err) return res.render('home', { notices: [], events: [] });
        notices = notices.map(formatNotice); 
        db.query('SELECT e.*, u.name as organizer FROM events e JOIN users u ON e.user_id = u.id WHERE e.status = "active" AND e.event_date >= CURDATE() ORDER BY e.event_date ASC LIMIT 3', function(err, events) {
            if (err) return res.render('home', { notices: notices, events: [] });
            events = events.map(formatEvent);
            res.render('home', { notices: notices, events: events });
        });
    });
});

app.get('/notices', function (req, res) {
    db.query('SELECT n.*, u.name as author, u.address as location FROM notices n JOIN users u ON n.user_id = u.id WHERE n.status = "active" ORDER BY n.created_at DESC', function(err, notices) {
        if (err) return res.render('notices', { notices: [] });
        res.render('notices', { notices: notices.map(formatNotice) });
    });
});

app.get('/notice/:id', function (req, res) {
    db.query('SELECT n.*, u.name as author, u.address as location FROM notices n JOIN users u ON n.user_id = u.id WHERE n.id = ? AND n.status = "active"', [req.params.id], function(err, results) {
        if (err || results.length === 0) return res.redirect('/notices');e
        var notice = results[0];
        notice.date = getTimeAgo(notice.created_at);
        res.render('notice-detail', { notice: notice });
    });
});

app.get('/events', function (req, res) { 
    db.query('SELECT e.*, u.name as organizer FROM events e JOIN users u ON e.user_id = u.id WHERE e.status = "active" AND e.event_date >= CURDATE() ORDER BY e.event_date ASC', function(err, events) {
        if (err) return res.render('events', { events: [] });
        res.render('events', { events: events.map(formatEvent) });
    });
});

// ============================================
// SEARCH ROUTE - NEW FEATURE
// ============================================
app.get('/search', function (req, res) {
    var query = req.query.q || '';
    var type  = req.query.type || 'all';

    if (!query || query.trim() === '') {
        return res.render('search-results', {
            query: '', type: type,
            notices: [], events: [],
            message: 'Please enter a search term'
        });
    }

    var searchTerm = '%' + query + '%';
    var noticeSQL = 'SELECT n.*, u.name as author, u.address as location FROM notices n JOIN users u ON n.user_id = u.id WHERE n.status = "active" AND (n.title LIKE ? OR n.description LIKE ? OR n.category LIKE ? OR u.name LIKE ?) ORDER BY n.created_at DESC';
    var eventSQL  = 'SELECT e.*, u.name as organizer FROM events e JOIN users u ON e.user_id = u.id WHERE e.status = "active" AND e.event_date >= CURDATE() AND (e.title LIKE ? OR e.description LIKE ? OR e.location LIKE ? OR u.name LIKE ?) ORDER BY e.event_date ASC'; 
    var params    = [searchTerm, searchTerm, searchTerm, searchTerm];

    function render(notices, events) { 
        var message = null;
        if (type === 'notices' && notices.length === 0) message = 'No notices found';
        if (type === 'events'  && events.length  === 0) message = 'No events found';
        if (type === 'all'     && notices.length === 0 && events.length === 0) message = 'No results found';
        res.render('search-results', { query: query, type: type, notices: notices, events: events, message: message });
    }

    if (type === 'notices') {s
        db.query(noticeSQL, params, function(err, notices) {
            if (err) return res.render('search-results', { query: query, type: type, notices: [], events: [], message: 'Search error' });
            render(notices.map(formatNotice), []);
        });
    } else if (type === 'events') {
        db.query(eventSQL, params, function(err, events) {
            if (err) return res.render('search-results', { query: query, type: type, notices: [], events: [], message: 'Search error' });
            render([], events.map(formatEvent));
        });
    } else {
        // type === 'all' — run both queries
        db.query(noticeSQL, params, function(err, notices) {
            if (err) notices = [];
            db.query(eventSQL, params, function(err2, events) {
                if (err2) events = [];
                render(notices.map(formatNotice), events.map(formatEvent));
            });
        });
    }
});

app.get('/about', function (req, res) { res.render('about'); });
app.get('/contact', function (req, res) { res.render('contact'); });

app.get('/404', function (req, res) {
    res.status(404).render('404');
});

// Forgot Password - Redirects to 404
app.get('/forgot-password', function (req, res) {
    res.status(404).render('404');
});

// ============================================
// AUTHENTICATION ROUTES
// ============================================

app.get('/login', function (req, res) {
    req.session.user ? res.redirect('/') : res.render('login', { error: null });
});

app.post('/login', function (req, res) {
    db.query('SELECT * FROM users WHERE email = ?', [req.body.email], function(err, results) {
        if (err || results.length === 0) {
            return res.render('login', { error: 'Invalid email or password' });
        }

        var user = results[0];

        bcrypt.compare(req.body.password, user.password, function(err, isMatch) {
            if (err || !isMatch) {
                return res.render('login', { error: 'Invalid email or password' });
            }

            req.session.user = {
                id: user.id,
                name: user.name, 
                email: user.email, 
                address: user.address, 
                role: user.role 
            };

            res.redirect(user.role === 'admin' ? '/admin/dashboard' : '/'); 
        });
    });
});

app.get('/logout', function (req, res) { 
    req.session.destroy(); 
    res.redirect('/'); 
});

app.get('/register', function (req, res) { 
    req.session.user ? res.redirect('/') : res.render('register', { error: null }); 
});

app.post('/register', function (req, res) { 
    var username = req.body.name; 
    var email = req.body.email; 
    var password = req.body.password; 
    var passwordVer = req.body.password; 

    if (password === passwordVer) { 
        const hashedPassword = bcrypt.hashSync(password, 10); 
        console.log('Hashed Password:', hashedPassword); 

        db.query( 
            'INSERT INTO users(name, email, address, password, role) VALUES (?, ?, ?, ?, ?)', 
            [username, email, req.body.address, hashedPassword, 'user'], 
            function (error, results, fields) { 
                if (error) { 
                    console.log('Oops some error occurred executing the SQL query', error); 
                    return res.render('register', { error: err }); 
                } else { 
                    console.log('new user record has been entered successfully entered into the database'); 
                    res.redirect('/login'); 
                }
            }
        );
    } else {
        res.send("Oops! your passwords don't match");
    }
});

// ============================================
// PROTECTED ROUTES (Login required)
// ============================================

app.get('/profile', isLoggedIn, function (req, res) { 
    res.render('profile'); 
});

app.get('/my-notices', isLoggedIn, function (req, res) { 
    db.query('SELECT n.*, u.name as author, u.address as location FROM notices n JOIN users u ON n.user_id = u.id WHERE n.user_id = ? ORDER BY n.created_at DESC', [req.session.user.id], function(err, notices) { 
        if (err) return res.render('my-notices', { notices: [] }); 
        res.render('my-notices', { notices: notices.map(formatNotice) }); 
    });
});

app.get('/post-notice', isLoggedIn, function (req, res) { 
    res.render('post-notice', { error: null, success: null }); 
});

app.post('/post-notice', isLoggedIn, upload.array('images', 5), function (req, res) { 
    var imagePaths = req.files ? req.files.map(function(f) { return '/public/uploads/' + f.filename; }) : []; 
    var data = [req.session.user.id, req.body.category, req.body.title, req.body.description, JSON.stringify(imagePaths), getBadge(req.body.category), 'pending']; 
    
    db.query('INSERT INTO notices (user_id, category, title, description, images, badge, status) VALUES (?, ?, ?, ?, ?, ?, ?)', data, function(err, result) { 
        if (err) return res.render('post-notice', { error: 'Failed to post.', success: null }); 
        res.render('post-notice', { error: null, success: 'Notice submitted! Waiting for admin approval.' }); 
    });
});
// Render edit notice page with existing notice data for the given notice ID. The user must be logged in and either the creator of the notice or an admin to access this page.
// Admin users can edit any notice, while regular users can only edit their own notices.
// If the notice does not exist or the user does not have permission to edit it, redirect to the my-notices page.
app.get('/edit-notice/:id', isLoggedIn, function (req, res) { 
    var isAdmin = req.session.user.role === 'admin'; 
    var query = isAdmin ? 
        'SELECT n.*, u.address as location FROM notices n JOIN users u ON n.user_id = u.id WHERE n.id = ?' : 
        'SELECT n.*, u.address as location FROM notices n JOIN users u ON n.user_id = u.id WHERE n.id = ? AND n.user_id = ?'; 
    var params = isAdmin ? [req.params.id] : [req.params.id, req.session.user.id]; 
    
    db.query(query, params, function(err, results) { 
        if (err || results.length === 0) return res.redirect('/my-notices'); 
        res.render('edit-notice', { notice: results[0] }); 
    });
});
// Handle form submission for editing a notice, including image uploads (up to 5 images).
// The user must be logged in and either the creator of the notice or an admin to edit. The form allows users to keep existing images and upload new ones.
// The final set of images is limited to 5. The notice is updated in the database with the new data. If there is an error during the update, log the error and redirect to the my-notices page.
// If the update is successful, redirect to the my-notices page.
app.post('/edit-notice/:id', isLoggedIn, upload.array('newImages', 5), function (req, res) { 
    var keepImages = []; 
    try { keepImages = JSON.parse(req.body.keepImages || '[]'); } catch(e) {} 
    var newImages = req.files ? req.files.map(function(f) { return '/public/uploads/' + f.filename; }) : []; 
    var finalImages = keepImages.concat(newImages).slice(0, 5); 
    
    var isAdmin = req.session.user.role === 'admin'; 
    var checkQuery = isAdmin ? 'SELECT * FROM notices WHERE id = ?' : 'SELECT * FROM notices WHERE id = ? AND user_id = ?'; 
    var checkParams = isAdmin ? [req.params.id] : [req.params.id, req.session.user.id]; 
    
    db.query(checkQuery, checkParams, function(err, results) { 
        if (err || results.length === 0) return res.redirect('/my-notices'); 
        var data = [req.body.category, req.body.title, req.body.description, JSON.stringify(finalImages), getBadge(req.body.category), req.params.id]; 
        db.query('UPDATE notices SET category = ?, title = ?, description = ?, images = ?, badge = ? WHERE id = ?', data, function(err) { 
            if (err) console.error('Error:', err);
            res.redirect('/my-notices'); 
    });
});

app.post('/delete-notice/:id', isLoggedIn, function (req, res) {
    var isAdmin = req.session.user.role === 'admin';
    var query = isAdmin ? 'DELETE FROM notices WHERE id = ?' : 'DELETE FROM notices WHERE id = ? AND user_id = ?';
    var params = isAdmin ? [req.params.id] : [req.params.id, req.session.user.id];
    
    db.query(query, params, function(err) {
        if (err) console.error('Error:', err);
        res.redirect('/my-notices');
    });
});

app.post('/report-notice/:id', isLoggedIn, function (req, res) {
    var data = [req.params.id, req.session.user.id, req.body.reason];
    db.query('INSERT INTO reports (notice_id, user_id, reason) VALUES (?, ?, ?)', data, function(err, result) {
        if (err) console.error('Error reporting notice:', err);
        res.redirect('/notice/' + req.params.id);
    });
});

// Edit Profile - GET
app.get('/edit-profile', isLoggedIn, function (req, res) {
    res.render('edit-profile', { error: null, success: null });
});

// Edit Profile - POST
app.post('/edit-profile', isLoggedIn, function (req, res) {
    var data = [req.body.name, req.body.email, req.body.address, req.session.user.id];
    
    db.query('UPDATE users SET name = ?, email = ?, address = ? WHERE id = ?', data, function(err) {
        if (err) {
            if (err.code === 'ER_DUP_ENTRY') {
                return res.render('edit-profile', { error: 'Email already in use.', success: null });
            }
            return res.render('edit-profile', { error: 'Failed to update profile.', success: null });
        }
        
        // Update session data
        req.session.user.name = req.body.name;
        req.session.user.email = req.body.email;
        req.session.user.address = req.body.address;
        
        res.render('edit-profile', { error: null, success: 'Profile updated successfully!' });
    });
});

// Change Password - GET
app.get('/change-password', isLoggedIn, function (req, res) {
    res.render('change-password', { error: null, success: null });
});

// Change Password - POST
app.post('/change-password', isLoggedIn, function (req, res) {
    // Verify current password
    db.query('SELECT password FROM users WHERE id = ?', [req.session.user.id], function(err, results) {
        if (err || results.length === 0) {
            return res.render('change-password', { error: 'An error occurred.', success: null });
        }
        
        var currentHashedPassword = results[0].password;
        
        // Check if current password is hashed or plain text
        var verifyPassword = currentHashedPassword.startsWith('$2b$') 
            ? bcrypt.compare(req.body.current_password, currentHashedPassword)
            : Promise.resolve(currentHashedPassword === req.body.current_password);
        
        verifyPassword.then(function(isMatch) {
            if (!isMatch) {
                return res.render('change-password', { error: 'Current password is incorrect.', success: null });
            }
            
            if (req.body.new_password !== req.body.confirm_password) {
                return res.render('change-password', { error: 'New passwords do not match.', success: null });
            }
            
            if (req.body.new_password.length < 6) {
                return res.render('change-password', { error: 'Password must be at least 6 characters.', success: null });
            }
            
            // Hash the new password
            const hashedPassword = bcrypt.hashSync(req.body.new_password, 10);
            console.log('New Hashed Password:', hashedPassword);
            
            // Update password with hashed version
            db.query('UPDATE users SET password = ? WHERE id = ?', [hashedPassword, req.session.user.id], function(err) {
                if (err) {
                    return res.render('change-password', { error: 'Failed to update password.', success: null });
                }
                res.render('change-password', { error: null, success: 'Password changed successfully!' });
            });
        }).catch(function(err) {
            return res.render('change-password', { error: 'An error occurred.', success: null });
        });
    });
});

// ============================================
// ADMIN ROUTES (Admin only)
// ============================================

app.get('/admin/dashboard', isAdmin, function (req, res) {
    db.query('SELECT COUNT(*) as count FROM notices WHERE status = "pending"', function(err, pendingCount) {
        if (err) {
            return res.render('admin-dashboard', { pendingCount: 0, reportCount: 0 });
        }
        db.query('SELECT COUNT(*) as count FROM reports WHERE status = "pending"', function(err, reportCount) {
            res.render('admin-dashboard', { 
                pendingCount: pendingCount && pendingCount[0] ? pendingCount[0].count : 0,
                reportCount: reportCount && reportCount[0] ? reportCount[0].count : 0
            });
        });
    });
});

app.get('/admin/pending', isAdmin, function (req, res) {
    db.query('SELECT n.*, u.name as author, u.address as location FROM notices n JOIN users u ON n.user_id = u.id WHERE n.status = "pending" ORDER BY n.created_at DESC', function(err, notices) {
        if (err) return res.render('admin-pending', { notices: [] });
        res.render('admin-pending', { notices: notices.map(formatNotice) });
    });
});

app.post('/admin/approve/:id', isAdmin, function (req, res) {
    db.query('UPDATE notices SET status = "active" WHERE id = ?', [req.params.id], function(err) {
        if (err) console.error('Error:', err);
        res.redirect('/admin/pending');
    });
});

app.post('/admin/reject/:id', isAdmin, function (req, res) {
    db.query('UPDATE notices SET status = "rejected" WHERE id = ?', [req.params.id], function(err) {
        if (err) console.error('Error:', err);
        res.redirect('/admin/pending');
    });
});

app.get('/admin/all-notices', isAdmin, function (req, res) {
    db.query('SELECT n.*, u.name as author, u.address as location FROM notices n JOIN users u ON n.user_id = u.id ORDER BY n.created_at DESC', function(err, notices) {
        if (err) return res.render('admin-all-notices', { notices: [] });
        res.render('admin-all-notices', { notices: notices.map(formatNotice) });
    });
});

app.get('/admin/reports', isAdmin, function (req, res) {
    db.query('SELECT r.*, n.title as notice_title, u1.name as reporter_name, u2.name as notice_author FROM reports r JOIN notices n ON r.notice_id = n.id JOIN users u1 ON r.user_id = u1.id JOIN users u2 ON n.user_id = u2.id WHERE r.status = "pending" ORDER BY r.created_at DESC', function(err, reports) {
        if (err) return res.render('admin-reports', { reports: [] });
        res.render('admin-reports', { reports: reports });
    });
});

app.post('/admin/dismiss-report/:id', isAdmin, function (req, res) {
    db.query('UPDATE reports SET status = "dismissed" WHERE id = ?', [req.params.id], function(err) {
        if (err) console.error('Error:', err);
        res.redirect('/admin/reports');
    });
});

app.post('/admin/action-report/:id', isAdmin, function (req, res) {
    db.query('SELECT notice_id FROM reports WHERE id = ?', [req.params.id], function(err, results) {
        if (err || results.length === 0) return res.redirect('/admin/reports');
        var noticeId = results[0].notice_id;
        db.query('DELETE FROM notices WHERE id = ?', [noticeId], function(err) {
            db.query('UPDATE reports SET status = "resolved" WHERE id = ?', [req.params.id], function(err) {
                res.redirect('/admin/reports');
            });
        });
    });
});

// Admin - View All Events
app.get('/admin/all-events', isAdmin, function (req, res) {
    db.query('SELECT e.*, u.name as organizer FROM events e JOIN users u ON e.user_id = u.id ORDER BY e.event_date DESC', function(err, events) {
        if (err) return res.render('admin-all-events', { events: [] });
        res.render('admin-all-events', { events: events.map(formatEvent) });
    });
});

// Admin - Edit Event Page
app.get('/admin/edit-event/:id', isAdmin, function (req, res) {
    db.query('SELECT * FROM events WHERE id = ?', [req.params.id], function(err, results) {
        if (err || results.length === 0) return res.redirect('/admin/all-events');
        res.render('admin-edit-event', { event: results[0], error: null, success: null });
    });
});

// Admin - Edit Event - POST
app.post('/admin/edit-event/:id', isAdmin, function (req, res) {
    var data = [req.body.title, req.body.description, req.body.event_date, req.body.event_time, req.body.event_end_time || null, req.body.location, req.params.id];
    db.query('UPDATE events SET title = ?, description = ?, event_date = ?, event_time = ?, event_end_time = ?, location = ? WHERE id = ?', data, function(err) {
        if (err) {
            db.query('SELECT * FROM events WHERE id = ?', [req.params.id], function(err, results) {
                res.render('admin-edit-event', { event: results[0], error: 'Failed to update event.', success: null });
            });
        } else {
            res.redirect('/admin/all-events');
        }
    });
});

// Admin - Delete Event
app.post('/admin/delete-event/:id', isAdmin, function (req, res) {
    db.query('DELETE FROM events WHERE id = ?', [req.params.id], function(err) {
        if (err) console.error('Error:', err);
        res.redirect('/admin/all-events');
    });
});

// Admin - Post Event
app.get('/admin/post-event', isAdmin, function (req, res) {
    res.render('admin-post-event', { error: null, success: null });
});

app.post('/admin/post-event', isAdmin, function (req, res) {
    var data = [req.session.user.id, req.body.title, req.body.description, req.body.event_date, req.body.event_time, req.body.event_end_time || null, req.body.location, 'active'];
    
    db.query('INSERT INTO events (user_id, title, description, event_date, event_time, event_end_time, location, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', data, function(err, result) {
        if (err) return res.render('admin-post-event', { error: 'Failed to post event.', success: null });
        res.render('admin-post-event', { error: null, success: 'Event posted successfully!' });
    });
});

// ============================================
// 404 CATCH-ALL HANDLER (must be last route)
// ============================================
app.use(function (req, res) {
    res.status(404).render('404');
});

// ============================================
// START SERVER
// ============================================
app.listen(3000);
console.log('Server: http://localhost:3000');

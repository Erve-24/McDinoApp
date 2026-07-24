const express = require('express');
const mysql = require('mysql2');
const session = require('express-session');
const flash = require('connect-flash');
const multer = require('multer');
const app = express();

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, 'public/images');
    },
    filename: (req, file, cb) => {
        cb(null, file.originalname); 
    }
});

const upload = multer({ storage: storage });

const db = mysql.createConnection({
    host: 'c237-hannah-mysql.mysql.database.azure.com',
    user: 'c237_027',
    password: 'c237027@2026!',
    database: 'c237_027_t3ca2',
    ssl: { 
        rejectUnauthorized: false
    }
});

db.connect((err) => {
    if (err) {
        console.error('Error connecting to MySQL:', err);
        return;
    }
    console.log('Connected to MySQL database');
});

//Eve PART A
app.set('view engine', 'ejs');
app.use(express.static('public'));
app.use(express.urlencoded({
    extended: false
}));

app.use(session({
    secret: 'secret',
    resave: false,
    saveUninitialized: true,
    cookie: { maxAge: 1000 * 60 * 60 * 24 * 7 } 
}));

app.use(flash());

const checkAuthenticated = (req, res, next) => {
    if (req.session.user) {
        return next();
    } else {
        req.flash('error', 'Please log in to view this resource');
        res.redirect('/login');
    }
};


const checkAdmin = (req, res, next) => {
    if (req.session.user.role === 'admin') {
        return next();
    } else {
        req.flash('error', 'Access denied');
        res.redirect('/menu');
    }
};


const validateRegistration = (req, res, next) => {
    const { username, email, password, address, contact, role } = req.body;

    if (!username || !email || !password || !address || !contact || !role) {
        return res.status(400).send('All fields are required.');
    }
    
    if (password.length < 6) {
        req.flash('error', 'Password should be at least 6 or more characters long');
        req.flash('formData', req.body);
        return res.redirect('/register');
    }
    next();
};


app.get('/',  (req, res) => {
    res.render('index', {user: req.session.user} );
});

app.get('/inventory', checkAuthenticated, checkAdmin, (req, res) => {
    db.query('SELECT * FROM products', (error, results) => {
      if (error) throw error;
      res.render('inventory', { products: results, user: req.session.user });
    });
});

app.get('/register', (req, res) => {
    res.render('register', { messages: req.flash('error'), formData: req.flash('formData')[0] });
});

app.post('/register', validateRegistration, (req, res) => {

    const { username, email, password, address, contact, role } = req.body;

    const sql = 'INSERT INTO users (username, email, password, address, contact, role) VALUES (?, ?, SHA2(?, 256), ?, ?, ?)';
    db.query(sql, [username, email, password, address, contact, role], (err, result) => {
        if (err) {
            throw err;
        }
        console.log(result);
        req.flash('success', 'Registration successful! Please log in.');
        res.redirect('/login');
    });
});

app.get('/login', (req, res) => {
    res.render('login', { messages: req.flash('success'), errors: req.flash('error') });
});

app.post('/login', (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
        req.flash('error', 'All fields are required.');
        return res.redirect('/login');
    }
    const sql = 'SELECT * FROM users WHERE username = ? AND password = SHA2(?, 256)';
    db.query(sql, [username, password], (err, results) => {
        if (err) {
            throw err;
        }

        if (results.length > 0) {
            req.session.user = results[0]; 
            req.flash('success', 'Login successful!');
            if(req.session.user.role == 'user')
                res.redirect('/menu');
            else
                res.redirect('/inventory');
        } else {
            req.flash('error', 'Invalid username or password.');
            res.redirect('/login');
        }
    });
});

app.get('/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/');
});



//Shaun Part B
app.get('/addFood', checkAuthenticated, checkAdmin, (req, res) => {
    res.render('addFood', {user: req.session.user } ); 
});

app.post('/addFood', upload.single('image'),  (req, res) => {
    const { name, quantity, price} = req.body;
    let image;
    if (req.file) {
        image = req.file.filename; 
    } else {
        image = null;
    }

    const sql = 'INSERT INTO products (productName, quantity, price, image) VALUES (?, ?, ?, ?)';

    db.query(sql , [name, quantity, price, image], (error, results) => {
        if (error) {
            console.error("Error adding product:", error);
            res.status(500).send('Error adding product');
        } else {
            res.redirect('/inventory');
        }
    });
});

app.get('/add-to-cart/:id', checkAuthenticated, (req, res) => {
    const productId = parseInt(req.params.id);
    
    // Use req.query for GET requests instead of req.body
    // If no quantity is provided in the URL, it defaults to 1
    const quantity = parseInt(req.query.quantity) || 1;

    db.query('SELECT * FROM products WHERE productId = ?', [productId], (error, results) => {
        if (error) throw error;

        if (results.length > 0) {
            const product = results[0];
            
            // 1. Initialize the cart if it doesn't exist yet
            if (!req.session.cart) {
                req.session.cart = [];
            }
            
            // 2. Check if the item is already in the cart
            const existingItem = req.session.cart.find(item => item.productId === productId);
            if (existingItem) {
                existingItem.quantity += quantity;
            } else {
                // 3. Add new item to the cart
                req.session.cart.push({
                    productId: product.productId,
                    productName: product.productName,
                    price: product.price,
                    quantity: quantity,
                    image: product.image
                });
            }

            // 4. Safely save the session before redirecting
            req.session.save((err) => {
                if (err) {
                    console.error("Session save error:", err);
                }
                res.redirect('/cart');
            });
            
        } else {
            res.status(404).send("Food not found");
        }
    });
});

app.post('/add-to-cart/:id', checkAuthenticated, (req, res) => {
    const productId = parseInt(req.params.id);
    const quantity = parseInt(req.body.quantity) || 1;

    db.query('SELECT * FROM products WHERE productId = ?', [productId], (error, results) => {
        if (error) throw error;

        if (results.length > 0) {
            const product = results[0];
            if (!req.session.cart) {
                req.session.cart = [];
            }
            
            const existingItem = req.session.cart.find(item => item.productId === productId);
            if (existingItem) {
                existingItem.quantity += quantity;
            } else {
                req.session.cart.push({
                    productId: product.productId,
                    productName: product.productName,
                    price: product.price,
                    quantity: quantity,
                    image: product.image
                });
            }

            // FIX: Force the session to save before redirecting
            req.session.save((err) => {
                if (err) {
                    console.error("Session save error:", err);
                }
                res.redirect('/cart');
            });
            
        } else {
            res.status(404).send("Food not found");
        }
    });
});

//Jok Thong Part C
app.get('/menu', checkAuthenticated, (req, res) => {
    db.query('SELECT * FROM products', (error, results) => {
        if (error) throw error;
        res.render('menu', { user: req.session.user, products: results });
      });
});

app.get('/cart', checkAuthenticated, (req, res) => {
    const cart = req.session.cart || [];
    res.render('cart', { cart, user: req.session.user });
});

app.get('/food/:id', checkAuthenticated, (req, res) => {
  const productId = req.params.id;

  db.query('SELECT * FROM products WHERE productId = ?', [productId], (error, results) => {
      if (error) throw error;

      if (results.length > 0) {
          res.render('food', { product: results[0], user: req.session.user  });
      } else {
          res.status(404).send('Food not found');
      }
  });
});

//Aiman Part D 
app.get('/updateFood/:id',checkAuthenticated, checkAdmin, (req,res) => {
    const productId = req.params.id;
    const sql = 'SELECT * FROM products WHERE productId = ?';

    db.query(sql , [productId], (error, results) => {
        if (error) throw error;
        if (results.length > 0) {
            res.render('updateFood', { food: results[0] });
        } else {
            res.status(404).send('Food not found');
        }
    });
});


app.post('/updateFood/:id', upload.single('image'), (req, res) => {
    const productId = req.params.id;
    const { name, quantity, price } = req.body;
    let image  = req.body.currentImage; 
    if (req.file) {
        image = req.file.filename; 
    } 

    const sql = 'UPDATE products SET productName = ? , quantity = ?, price = ?, image =? WHERE productId = ?';
    db.query(sql, [name, quantity, price, image, productId], (error, results) => {
        if (error) {
            console.error("Error updating product:", error);
            res.status(500).send('Error updating product');
        } else {

            res.redirect('/inventory');
        }
    });
});

//Aiman PART E
app.get('/deleteFood/:id', (req, res) => {
    const productId = req.params.id;

    db.query('DELETE FROM products WHERE productId = ?', [productId], (error, results) => {
        if (error) {
            console.error("Error deleting product:", error);
            res.status(500).send('Error deleting product');
        } else {
            res.redirect('/inventory');
        }
    });
});

// Sihan PART F - Search & Sort Food
app.get('/search', checkAuthenticated, (req, res) => {
    const keyword = req.query.keyword || '';
    const sort = req.query.sort || '';

    let sql = `
        SELECT *
        FROM products
        WHERE productName LIKE ?
    `;

    if (sort === 'priceAsc') {
        sql += " ORDER BY price ASC";
    } else if (sort === 'priceDesc') {
        sql += " ORDER BY price DESC";
    } else if (sort === 'name') {
        sql += " ORDER BY productName ASC";
    }

    db.query(sql, ['%' + keyword + '%'], (err, results) => {
        if (err) {
            console.error(err);
            return res.status(500).send("Database Error");
        }

        res.render('menu', {
            user: req.session.user,
            products: results,
            keyword,
            sort
        });
    });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));

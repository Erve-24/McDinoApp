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
    host: 'localhost',
    user: 'root',
    password: 'San2004$',
    database: 'C237_ca2',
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
    db.query('SELECT * FROM food', (error, results) => {
      if (error) throw error;
      res.render('inventory', { food: results, user: req.session.user });
    });
});

app.get('/register', (req, res) => {
    res.render('register', { messages: req.flash('error'), formData: req.flash('formData')[0] });
});

app.post('/register', validateRegistration, (req, res) => {

    const { username, email, password, address, contact, role } = req.body;

    const sql = 'INSERT INTO users (username, email, password, address, contact, role) VALUES (?, ?, SHA1(?), ?, ?, ?)';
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
    const { email, password } = req.body;

    if (!email || !password) {
        req.flash('error', 'All fields are required.');
        return res.redirect('/login');
    }
    const sql = 'SELECT * FROM users WHERE email = ? AND password = SHA2(?, 256)';
    db.query(sql, [email, password], (err, results) => {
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
            req.flash('error', 'Invalid email or password.');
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

    const sql = 'INSERT INTO food (productName, quantity, price, image) VALUES (?, ?, ?, ?)';

    db.query(sql , [name, quantity, price, image], (error, results) => {
        if (error) {
            console.error("Error adding food:", error);
            res.status(500).send('Error adding food');
        } else {
            res.redirect('/inventory');
        }
    });
});


app.post('/add-to-cart/:id', checkAuthenticated, (req, res) => {
    const productId = parseInt(req.params.id);
    const quantity = parseInt(req.body.quantity) || 1;

    db.query('SELECT * FROM food WHERE productId = ?', [productId], (error, results) => {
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
                    productId: food.productId,
                    productName: food.productName,
                    price: food.price,
                    quantity: quantity,
                    image: food.image
                });
            }

            res.redirect('/cart');
        } else {
            res.status(404).send("Food not found");
        }
    });
});

//Jok Thong Part C
app.get('/menu', checkAuthenticated, (req, res) => {
    db.query('SELECT * FROM food', (error, results) => {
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

  db.query('SELECT * FROM food WHERE productId = ?', [productId], (error, results) => {
      if (error) throw error;

      if (results.length > 0) {
          res.render('food', { food: results[0], user: req.session.user  });
      } else {
          res.status(404).send('Food not found');
      }
  });
});

//Aiman Part D 
app.get('/updateFood/:id',checkAuthenticated, checkAdmin, (req,res) => {
    const productId = req.params.id;
    const sql = 'SELECT * FROM food WHERE productId = ?';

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

    const sql = 'UPDATE food SET productName = ? , quantity = ?, price = ?, image =? WHERE productId = ?';
    db.query(sql, [name, quantity, price, image, productId], (error, results) => {
        if (error) {
            console.error("Error updating food:", error);
            res.status(500).send('Error updating food');
        } else {

            res.redirect('/inventory');
        }
    });
});

//Aiman PART E
app.get('/deleteFood/:id', (req, res) => {
    const productId = req.params.id;

    db.query('DELETE FROM food WHERE productId = ?', [productId], (error, results) => {
        if (error) {
            console.error("Error deleting food:", error);
            res.status(500).send('Error deleting food');
        } else {
            res.redirect('/inventory');
        }
    });
});

//Sihan PART F


const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));

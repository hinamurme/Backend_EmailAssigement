
const express = require("express")
const route = express.Router();
const authMiddleware=require('../middleware/middleware.js')
const {registerUser,loginUser} = require('../controllers/authController.js')

route.post("/register", registerUser);
route.post("/login",loginUser)

// Protected Route
route.get("/profile", authMiddleware, (req, res) => {
    res.status(200).json({
        message: "Profile Access Successful",
        user: req.user
    });
});

module.exports = route;
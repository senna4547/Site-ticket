const express = require('express');
const router = express.Router();

// Rota para verificar o usuário logado (GET /auth/user)
router.get('/user', (req, res) => {
    if (req.user) {
        // Retorna as informações do usuário para o frontend
        res.json({
            isLoggedIn: true,
            id: req.user.id,
            username: req.user.username,
            avatar: req.user.avatar,
        });
    } else {
        res.json({ isLoggedIn: false });
    }
});

// Rota de Logout (GET /auth/logout)
router.get('/logout', (req, res, next) => {
    req.logout((err) => {
        if (err) { return next(err); }
        // Limpa a sessão e redireciona para a home
        req.session.destroy(() => {
            res.redirect('/');
        });
    });
});

module.exports = router;
// backend/middleware/requireLogin.js

/**
 * Middleware para garantir que o usuário está autenticado.
 * Se não estiver logado, redireciona para a página inicial (login).
 */
function requireLogin(req, res, next) {
    if (req.isAuthenticated()) {
        // Se estiver autenticado (logado), prossegue para a próxima função da rota.
        return next();
    }
    // Se não estiver autenticado, redireciona para a home
    console.log("[AUTH] Tentativa de acesso sem login. Redirecionando para /");
    res.redirect('/');
}

module.exports = requireLogin;
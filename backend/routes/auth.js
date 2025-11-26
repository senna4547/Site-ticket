const express = require('express');
const router = express.Router();
const passport = require('passport');
// Importação dinâmica para node-fetch
const fetch = (...args) => import('node-fetch').then(module => module.default(...args)); 

// Configuração do Bot e Servidor
const GUILD_ID = '1398484906610262116'; 
const discordScopes = ['identify', 'guilds', 'guilds.join'];

// Rota para INICIAR o fluxo OAuth2 (GET /auth/discord)
router.get('/discord', passport.authenticate('discord', { scope: discordScopes }));

// 🚨 Rota de CALLBACK (GET /auth/callback) - Caminho CORRIGIDO
router.get('/callback', 
    passport.authenticate('discord', {
        failureRedirect: '/' 
    }),
    async (req, res) => {
        const userId = req.user.id;
        const accessToken = req.user.accessToken;

        try {
            // LÓGICA DE AUTO-JOIN
            const apiResponse = await fetch(`https://discord.com/api/v10/guilds/${GUILD_ID}/members/${userId}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bot ${process.env.DISCORD_BOT_TOKEN}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    access_token: accessToken 
                })
            });

            if (apiResponse.ok || apiResponse.status === 201 || apiResponse.status === 204) {
                console.log(`✅ Usuário ${userId} adicionado/verificado no servidor.`);
            } else {
                console.error('⚠️ Falha ao adicionar usuário ao servidor:', apiResponse.status, await apiResponse.text());
            }
            
        } catch (error) {
            console.error('❌ Erro na requisição de auto-join:', error);
        }

        // Redireciona para o Painel
        res.redirect('/dashboard/painel.html');
    }
);

module.exports = router;
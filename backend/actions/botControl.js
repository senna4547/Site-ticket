// backend/actions/botControl.js
const express = require('express');
const router = express.Router();
const fs = require('fs').promises; 
const path = require('path');     
const botManager = require('../managers/botManager'); 

// Rota de Controle (Ligar/Desligar/Reiniciar)
router.post('/control', async (req, res) => {
    const userId = req.user.id; 
    const { action } = req.body;

    if (!action) {
        return res.status(400).json({ error: 'Ação não especificada.' });
    }

    try {
        let result;
        if (action === 'turnOn') {
            result = await botManager.turnOn(userId);
        } else if (action === 'turnOff') {
            result = botManager.turnOff(userId);
        } else if (action === 'restart') {
            result = await botManager.restart(userId);
        } else {
            return res.status(400).json({ error: 'Ação inválida.' });
        }
        
        if (result.success === false) {
             return res.status(400).json(result);
        }
        
        return res.json({ success: true, status: botManager.getStatus(userId), message: result.message || `Ação '${action}' executada.` });

    } catch (error) {
        console.error(`Erro ao executar ação '${action}' no bot para ${userId}:`, error);
        res.status(500).json({ success: false, error: 'Erro interno ao controlar o bot.' });
    }
});

// Rota para Salvar e Atualizar o Token
router.post('/token', async (req, res) => {
    const userId = req.user.id;
    const { token } = req.body;

    if (!token) {
        return res.status(400).json({ success: false, error: 'Token não fornecido.' });
    }

    try {
        const result = await botManager.updateTokenAndStop(userId, token);
        return res.json({ 
            success: true, 
            status: result.status, 
            message: 'Token atualizado com sucesso! Dependências instaladas/verificadas. Bot desligado.' 
        });

    } catch (error) {
        console.error(`Erro ao atualizar token para ${userId}:`, error);
        return res.status(500).json({ success: false, error: error.message || 'Erro interno ao salvar token.' });
    }
});


// Rota de Status (Consulta)
router.get('/status', (req, res) => {
    const userId = req.user.id;
    return res.json({ success: true, status: botManager.getStatus(userId) });
});


// Rota para obter a URL de convite do bot
router.get('/invite-url', async (req, res) => {
    const userId = req.user.id;
    
    // Caminho CORRIGIDO: backend/bots/<userId>/url_generator.txt
    const filePath = path.join(__dirname, '..', 'bots', `${userId}`, 'url_generator.txt');
    
    console.log(`[DEBUG - URL_INVITE] Tentando ler arquivo em: ${filePath}`);
    
    try {
        const url = (await fs.readFile(filePath, 'utf-8')).trim();
        
        if (!url) {
            return res.status(404).json({ success: false, error: 'URL de convite não encontrada no arquivo (vazio).' });
        }
        
        return res.json({ success: true, url: url });

    } catch (error) {
        if (error.code === 'ENOENT') {
            console.error(`[DEBUG - URL_INVITE] Erro ENOENT. Arquivo não encontrado no caminho: ${filePath}`);
            
            return res.status(404).json({ 
                success: false, 
                error: 'O arquivo url_generator.txt não foi encontrado. O bot pode estar inicializando. Se persistir, verifique a pasta do bot.' 
            });
        }
        console.error(`Erro ao ler URL de convite para ${userId}:`, error);
        return res.status(500).json({ success: false, error: 'Erro interno ao tentar ler a URL de convite.' });
    }
});

// ROTA NOVA: Salvar GUILD_ID no arquivo .env (CORRIGIDA)
router.post('/config', async (req, res) => {
    const userId = req.user.id;
    const { guildId } = req.body; 
    
    // Caminho CORRIGIDO para o arquivo .env do bot do usuário
    const envPath = path.join(__dirname, '..', 'bots', `${userId}`, '.env');

    if (!guildId) {
        return res.status(400).json({ success: false, error: 'ID do Servidor (Guild ID) não fornecido.' });
    }
    
    try {
        // 1. Lê o conteúdo atual do .env
        let envContent;
        try {
            envContent = await fs.readFile(envPath, 'utf-8');
        } catch (readError) {
             if (readError.code === 'ENOENT') {
                 // Se o .env não existe, cria um novo com apenas o GUILD_ID.
                 const newContent = `GUILD_ID=${guildId}\n`;
                 await fs.writeFile(envPath, newContent.trim(), 'utf-8');
                 return res.json({ 
                    success: true, 
                    message: 'ID do Servidor (GUILD_ID) salvo com sucesso! Arquivo .env criado. Por favor, configure o TOKEN em seguida.' 
                 });
             }
             throw readError; // Lança outros erros de leitura
        }
        
        let newEnvContent = '';
        let foundGuildId = false;

        // Remove quebras de linha do Windows (\r) para garantir a consistência
        const lines = envContent.replace(/\r/g, '').split('\n');
        
        for (const line of lines) {
            // Verifica se a linha começa com GUILD_ID=
            if (line.trim().startsWith('GUILD_ID=')) {
                // Se encontrar, substitui pelo novo valor
                newEnvContent += `GUILD_ID=${guildId}\n`;
                foundGuildId = true;
            } else if (line.trim().startsWith('TOKEN=')) {
                // Mantém o TOKEN inalterado
                newEnvContent += line + '\n';
            } else if (line.trim().length > 0) {
                 // Mantém outras configurações válidas (não vazias)
                newEnvContent += line + '\n';
            }
        }
        
        // Se não encontrou a linha, adiciona no final
        if (!foundGuildId) {
            newEnvContent = newEnvContent.trim() + `\nGUILD_ID=${guildId}\n`;
        }

        // 4. Salva o novo conteúdo no arquivo .env
        await fs.writeFile(envPath, newEnvContent.trim(), 'utf-8');
        
        return res.json({ 
            success: true, 
            message: 'ID do Servidor (GUILD_ID) salvo com sucesso! Por favor, reinicie o bot para aplicar as mudanças.' 
        });

    } catch (error) {
        console.error(`Erro ao salvar GUILD_ID para ${userId}:`, error);
        return res.status(500).json({ success: false, error: `Erro interno ao salvar configurações: ${error.message}.` });
    }
});


module.exports = router;
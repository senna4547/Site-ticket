// backend/models/ticketBot.js

class TicketBot {
    constructor(userId) {
        this.userId = userId;
        this.status = 'Desligado'; // 'Ligado', 'Desligado', 'Reiniciando'
        this.lastAction = null;
    }

    turnOn() {
        this.status = 'Ligado';
        this.lastAction = new Date().toLocaleString('pt-BR');
        return true;
    }

    turnOff() {
        this.status = 'Desligado';
        this.lastAction = new Date().toLocaleString('pt-BR');
        return true;
    }

    restart() {
        this.status = 'Reiniciando';
        // Simula um atraso para reinicialização
        setTimeout(() => {
            this.status = 'Ligado';
            this.lastAction = new Date().toLocaleString('pt-BR') + ' (Reiniciado)';
        }, 3000);
        this.lastAction = new Date().toLocaleString('pt-BR') + ' (Iniciando Reinício)';
        return true;
    }

    getStatus() {
        return {
            status: this.status,
            lastAction: this.lastAction,
            userId: this.userId
        };
    }
}

// ⚠️ Mapeamento de Bots: Na vida real, você usaria um banco de dados.
// Aqui, usamos um objeto para simular o estado de cada bot por usuário.
const botInstances = {};

// Função para obter ou criar uma instância de bot para um usuário
function getBotInstance(userId) {
    if (!botInstances[userId]) {
        console.log(`[BOT] Criando nova instância de bot para o usuário: ${userId}`);
        botInstances[userId] = new TicketBot(userId);
    }
    return botInstances[userId];
}

module.exports = { getBotInstance };
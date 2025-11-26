// backend/bots/ticketBotInstance.js

class TicketBot {
    constructor(userId) {
        this.userId = userId;
        this.status = 'Desligado'; // 'Ligado', 'Desligado', 'Reiniciando'
        this.lastAction = null;
    }

    turnOn() {
        if (this.status === 'Ligado') return false; 
        this.status = 'Ligado';
        this.lastAction = new Date().toLocaleString('pt-BR');
        return true;
    }

    turnOff() {
        if (this.status === 'Desligado') return false; 
        this.status = 'Desligado';
        this.lastAction = new Date().toLocaleString('pt-BR');
        return true;
    }

    restart() {
        this.status = 'Reiniciando';
        setTimeout(() => {
            this.status = 'Ligado';
            this.lastAction = new Date().toLocaleString('pt-BR') + ' (Reiniciado)';
            console.log(`[BOT] Bot do Usuário ${this.userId} reiniciado com sucesso.`);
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

const botInstances = {};

function getBotInstance(userId) {
    if (!botInstances[userId]) {
        console.log(`[BOT] Criando nova instância de bot para o usuário: ${userId}`);
        botInstances[userId] = new TicketBot(userId);
    }
    return botInstances[userId];
}

module.exports = { getBotInstance };
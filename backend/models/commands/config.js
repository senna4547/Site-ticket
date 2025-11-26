const { 
    SlashCommandBuilder, 
    EmbedBuilder, 
    ActionRowBuilder, 
    ButtonBuilder, 
    ButtonStyle,
    StringSelectMenuBuilder 
} = require('discord.js');
const fs = require('fs');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('config')
        .setDescription('Configura o sistema de tickets'),

    async execute(interaction) {
        // Defer para respostas efêmeras
        await interaction.deferReply({ flags: ['Ephemeral'] });

        // Ler configs e painéis
        const config = JSON.parse(fs.readFileSync('./data/config.json', 'utf8') || '{}');
        const panels = JSON.parse(fs.readFileSync('./data/panels.json', 'utf8') || '[]');

        // Embed principal
        const embed = new EmbedBuilder()
            .setTitle('Configuração de Tickets')
            .setDescription(
                `Escolha uma opção para configurar.\n\n` +
                `**Canal de Logs**: ${config.logChannel ? `<#${config.logChannel}>` : 'Não configurado'}\n` +
                `**Categoria de Tickets**: ${config.category ? `<#${config.category}>` : 'Não configurado'}\n` +
                `**Cor dos Embeds**: ${config.embedColor || '#0099ff'}\n` +
                `**Nome do Bot**: ${config.botName || 'Não configurado'}`
            )
            .setColor(config.embedColor || '#0099ff');

        // Linha de botões
        const buttonRow = new ActionRowBuilder()
            .addComponents(
                new ButtonBuilder()
                    .setCustomId('config_channels')
                    .setLabel('Canais')
                    .setStyle(ButtonStyle.Secondary)
                    .setEmoji('1419007217625071616'),
                new ButtonBuilder()
                    .setCustomId('config_ticket')
                    .setLabel('Ticket')
                    .setStyle(ButtonStyle.Secondary)
                    .setEmoji('1418986652357099550'),
                new ButtonBuilder()
                    .setCustomId('config_customize')
                    .setLabel('Personalizar')
                    .setStyle(ButtonStyle.Secondary)
                    .setEmoji('1418987598373716278')
            );

        // Select menu para painéis
        const panelOptions = panels.length > 0 
            ? panels.map(panel => ({
                label: `ID: ${panel.id} (${panel.type === 'botao' ? 'Botão' : 'Menu'})`,
                value: panel.id
            }))
            : [{ label: 'Nenhum painel disponível', value: 'none', description: 'Crie um painel primeiro' }];
        
        const panelRow = new ActionRowBuilder()
            .addComponents(
                new StringSelectMenuBuilder()
                    .setCustomId('select_panel')
                    .setPlaceholder('Selecione um painel para configurar')
                    .addOptions(panelOptions)
            );

        // Enviar mensagem final
        await interaction.editReply({ 
            embeds: [embed], 
            components: [buttonRow, panelRow],
            flags: ['Ephemeral']
        });
    },
};
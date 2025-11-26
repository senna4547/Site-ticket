const fs = require('fs');
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, StringSelectMenuBuilder } = require('discord.js');

const getPanel = (panelId) => {
    const panels = JSON.parse(fs.readFileSync('./data/panels.json', 'utf8') || '[]');
    return panels.find(p => p.id === panelId);
};

const upsertButton = async (client, panelId, buttonData) => {
    const panels = JSON.parse(fs.readFileSync('./data/panels.json', 'utf8') || '[]');
    const panel = panels.find(p => p.id === panelId);
    if (!panel) throw new Error('Painel não encontrado');
    if (!panel.buttons) panel.buttons = [];
    if (panel.buttons.some(b => b.customId === buttonData.customId)) throw new Error('Custom ID já existe');
    panel.buttons.push(buttonData);
    fs.writeFileSync('./data/panels.json', JSON.stringify(panels, null, 2));
    await updatePanelMessage(client, panel);
};

const upsertOption = async (client, panelId, optionData) => {
    const panels = JSON.parse(fs.readFileSync('./data/panels.json', 'utf8') || '[]');
    const panel = panels.find(p => p.id === panelId);
    if (!panel) throw new Error('Painel não encontrado');
    if (!panel.options) panel.options = [];
    if (panel.options.some(o => o.value === optionData.value)) throw new Error('Value já existe');
    panel.options.push(optionData);
    fs.writeFileSync('./data/panels.json', JSON.stringify(panels, null, 2));
    await updatePanelMessage(client, panel);
};

const removeButton = async (client, panelId, customId) => {
    const panels = JSON.parse(fs.readFileSync('./data/panels.json', 'utf8') || '[]');
    const panel = panels.find(p => p.id === panelId);
    if (!panel) throw new Error('Painel não encontrado');
    panel.buttons = panel.buttons.filter(b => b.customId !== customId);
    fs.writeFileSync('./data/panels.json', JSON.stringify(panels, null, 2));
    await updatePanelMessage(client, panel);
};

const removeOption = async (client, panelId, value) => {
    const panels = JSON.parse(fs.readFileSync('./data/panels.json', 'utf8') || '[]');
    const panel = panels.find(p => p.id === panelId);
    if (!panel) throw new Error('Painel não encontrado');
    panel.options = panel.options.filter(o => o.value !== value);
    fs.writeFileSync('./data/panels.json', JSON.stringify(panels, null, 2));
    await updatePanelMessage(client, panel);
};

const deletePanel = async (client, panelId) => {
    const panels = JSON.parse(fs.readFileSync('./data/panels.json', 'utf8') || '[]');
    const panel = panels.find(p => p.id === panelId);
    if (!panel) throw new Error('Painel não encontrado');
    try {
        const channel = await client.channels.fetch(panel.channelId);
        await channel.messages.delete(panel.messageId);
    } catch (error) {
        console.error('Erro ao excluir mensagem do painel:', error);
    }
    const updatedPanels = panels.filter(p => p.id !== panelId);
    fs.writeFileSync('./data/panels.json', JSON.stringify(updatedPanels, null, 2));
};

const updatePanelMessage = async (client, panel) => {
    if (!panel.channelId || !panel.messageId) {
        console.error('Erro: channelId ou messageId não definidos no painel');
        return;
    }
    try {
        const channel = await client.channels.fetch(panel.channelId);
        const message = await channel.messages.fetch(panel.messageId);
        const config = JSON.parse(fs.readFileSync('./data/config.json', 'utf8') || '{}');
        const embed = new EmbedBuilder()
            .setTitle(panel.title || 'Sistema de Tickets')
            .setDescription(panel.description || 'Clique abaixo para abrir um ticket.')
            .setColor(config.embedColor || '#0099ff');
        if (panel.banner) embed.setImage(panel.banner);
        if (panel.footer) embed.setFooter({ text: panel.footer });

        let row;
        if (panel.type === 'botao') {
            row = new ActionRowBuilder().addComponents(
                panel.buttons.map(b => {
                    const button = new ButtonBuilder()
                        .setCustomId(b.customId)
                        .setLabel(b.label)
                        .setStyle(b.style);
                    if (b.emoji) button.setEmoji(b.emoji);
                    return button;
                })
            );
        } else {
            const options = panel.options.map(o => ({
                label: o.label,
                value: o.value,
                description: o.description || undefined,
                emoji: o.emoji || undefined
            }));
            row = new ActionRowBuilder().addComponents(
                new StringSelectMenuBuilder()
                    .setCustomId('open_ticket_menu')
                    .setPlaceholder('Escolha uma opção')
                    .addOptions(options)
            );
        }
        await message.edit({ embeds: [embed], components: [row] });
    } catch (error) {
        console.error('Erro ao atualizar mensagem do painel:', error);
    }
};

module.exports = { getPanel, upsertButton, upsertOption, removeButton, removeOption, deletePanel, updatePanelMessage };
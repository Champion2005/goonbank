import {
  EmbedBuilder,
  MessageFlags,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
} from 'discord.js';
import type { AppConfig } from '../config.js';
import type { ClodClientLike } from '../clod.js';
import type { GoonBankDB } from '../db.js';

export interface CommandDeps {
  db: GoonBankDB;
  clod: ClodClientLike | null;
  config: AppConfig;
}

export const commandDefinitions = [
  new SlashCommandBuilder()
    .setName('link')
    .setDescription('Link your Discord account to your Clod Ledger username')
    .addStringOption((opt) =>
      opt
        .setName('clod_username')
        .setDescription('Your Clod Ledger owner username')
        .setRequired(true)
        .setMinLength(1)
        .setMaxLength(64),
    ),
  new SlashCommandBuilder()
    .setName('balance')
    .setDescription('View your GoonBank total, interest-eligible (24h+), and locked balances'),
  new SlashCommandBuilder()
    .setName('history')
    .setDescription('View your last 10 deposits, interest payouts, and withdrawals'),
  new SlashCommandBuilder()
    .setName('bank-stats')
    .setDescription('View GoonBank total user liabilities, live Clod vault balance, and reserve ratio'),
];

function formatNumber(n: number): string {
  return n.toLocaleString('en-US');
}

export async function handleSlashCommand(
  interaction: ChatInputCommandInteraction,
  deps: CommandDeps,
): Promise<void> {
  const { db, clod, config } = deps;

  switch (interaction.commandName) {
    case 'link': {
      const clodUsername = interaction.options.getString('clod_username', true).trim();
      const result = db.linkUser(interaction.user.id, clodUsername);

      if (!result.ok) {
        const msg =
          result.reason === 'discord_already_linked'
            ? `Your Discord account is already linked to Clod account **${result.existing}**.`
            : `Clod account **${result.existing}** is already linked to another Discord user.`;
        await interaction.reply({ content: msg, flags: MessageFlags.Ephemeral });
        return;
      }

      const embed = new EmbedBuilder()
        .setTitle('GoonBank Account Linked')
        .setColor(0xd4a843)
        .setDescription(
          `Successfully linked <@${interaction.user.id}> to Clod owner **${result.user.clod_owner}**.`,
        )
        .addFields({
          name: 'Next Step',
          value: `Send funds to \`${config.bankClodOwner}/${config.bankWalletName}\` on Clod Ledger to start earning 1% daily compounding interest after the 24h lockup.`,
        })
        .setTimestamp();

      await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
      return;
    }

    case 'balance': {
      const user = db.getUserByDiscordId(interaction.user.id);
      if (!user) {
        await interaction.reply({
          content: 'You have not linked a Clod account yet. Use `/link <clod_username>` first.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      const breakdown = db.getBalanceBreakdown(user.clod_owner);
      const embed = new EmbedBuilder()
        .setTitle(`GoonBank Balance — ${user.clod_owner}`)
        .setColor(0x22c55e)
        .addFields(
          { name: 'Total Balance', value: `**${formatNumber(breakdown.total)}**`, inline: true },
          {
            name: 'Interest-Eligible (≥24h)',
            value: `**${formatNumber(breakdown.eligible)}**`,
            inline: true,
          },
          { name: 'Locked (<24h)', value: `**${formatNumber(breakdown.locked)}**`, inline: true },
          {
            name: 'Est. Next Daily Payout (1%)',
            value: `+${formatNumber(breakdown.estimatedDailyInterest)}`,
            inline: false,
          },
        )
        .setFooter({ text: 'Interest compounds daily at 12:00 AM America/New_York' })
        .setTimestamp();

      await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
      return;
    }

    case 'history': {
      const user = db.getUserByDiscordId(interaction.user.id);
      if (!user) {
        await interaction.reply({
          content: 'You have not linked a Clod account yet. Use `/link <clod_username>` first.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      const items = db.getUserHistory(user.clod_owner, 10);
      if (items.length === 0) {
        await interaction.reply({
          content: `No transactions recorded yet for **${user.clod_owner}**.`,
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      const lines = items.map((item) => {
        const tsSec = Math.floor(new Date(item.createdAt).getTime() / 1000);
        const sign = item.type === 'withdrawal' ? '-' : '+';
        const label =
          item.type === 'deposit'
            ? 'DEPOSIT'
            : item.type === 'interest'
              ? 'INTEREST'
              : `WITHDRAW (${item.status.toUpperCase()})`;
        return `• **${label}** \`${sign}${formatNumber(item.amount)}\` — <t:${tsSec}:R> (\`${item.id}\`)`;
      });

      const embed = new EmbedBuilder()
        .setTitle(`Recent Activity — ${user.clod_owner}`)
        .setColor(0xd4a843)
        .setDescription(lines.join('\n'))
        .setTimestamp();

      await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
      return;
    }

    case 'bank-stats': {
      await interaction.deferReply();
      const liabilities = db.getTotalLiabilities();

      let vaultBalance: number | null = null;
      if (clod) {
        try {
          const wallet = await clod.getBankWallet(config.bankClodOwner, config.bankWalletName);
          vaultBalance = wallet ? wallet.balance : null;
        } catch {
          vaultBalance = null;
        }
      }

      let reserveText = 'Unavailable (Clod API offline)';
      if (vaultBalance !== null) {
        if (liabilities.total === 0) {
          reserveText = vaultBalance > 0 ? '∞ (0 liabilities)' : '100.00%';
        } else {
          reserveText = `${((vaultBalance / liabilities.total) * 100).toFixed(2)}%`;
        }
      }

      const embed = new EmbedBuilder()
        .setTitle(`GoonBank Vault Stats (${config.bankClodOwner})`)
        .setColor(
          vaultBalance !== null && vaultBalance < liabilities.total ? 0xef4444 : 0x22c55e,
        )
        .addFields(
          {
            name: 'Live Clod Vault Balance',
            value: vaultBalance !== null ? `**${formatNumber(vaultBalance)}**` : 'Unavailable',
            inline: true,
          },
          {
            name: 'Total User Liabilities',
            value: `**${formatNumber(liabilities.total)}**`,
            inline: true,
          },
          { name: 'Reserve Ratio', value: `**${reserveText}**`, inline: true },
          {
            name: 'Eligible / Locked Split',
            value: `${formatNumber(liabilities.eligible)} eligible · ${formatNumber(liabilities.locked)} locked`,
            inline: true,
          },
          {
            name: 'Active Depositors',
            value: `${formatNumber(liabilities.activeAccounts)}`,
            inline: true,
          },
        )
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
      return;
    }

    default:
      await interaction.reply({
        content: 'Unknown command.',
        flags: MessageFlags.Ephemeral,
      });
  }
}

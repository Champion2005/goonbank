import { Client, Events, GatewayIntentBits, MessageFlags, REST, Routes } from 'discord.js';
import type { AppConfig } from '../config.js';
import type { ClodClientLike } from '../clod.js';
import type { GoonBankDB } from '../db.js';
import { commandDefinitions, handleSlashCommand } from './commands.js';

export interface BotHandle {
  stop(): Promise<void>;
  isReady(): boolean;
}

export async function startDiscordBot(deps: {
  db: GoonBankDB;
  clod: ClodClientLike | null;
  config: AppConfig;
  logger?: Pick<Console, 'info' | 'warn' | 'error'>;
}): Promise<BotHandle | null> {
  const { db, clod, config, logger = console } = deps;

  if (!config.discordToken || !config.discordClientId) {
    logger.info('[discord] DISCORD_TOKEN or DISCORD_CLIENT_ID not set — Discord bot disabled.');
    return null;
  }

  const rest = new REST({ version: '10' }).setToken(config.discordToken);
  const body = commandDefinitions.map((cmd) => cmd.toJSON());

  try {
    if (config.discordGuildId) {
      await rest.put(
        Routes.applicationGuildCommands(config.discordClientId, config.discordGuildId),
        { body },
      );
      logger.info(`[discord] Registered ${body.length} guild slash commands for guild ${config.discordGuildId}.`);
    } else {
      await rest.put(Routes.applicationCommands(config.discordClientId), { body });
      logger.info(`[discord] Registered ${body.length} global slash commands.`);
    }
  } catch (error) {
    logger.error(
      `[discord] Failed to register slash commands: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  const client = new Client({
    intents: [GatewayIntentBits.Guilds],
  });

  let ready = false;

  client.once(Events.ClientReady, (c) => {
    ready = true;
    logger.info(`[discord] Logged in as ${c.user.tag}`);
  });

  client.on(Events.InteractionCreate, async (interaction) => {
    if (!interaction.isChatInputCommand()) return;
    try {
      await handleSlashCommand(interaction, { db, clod, config });
    } catch (error) {
      logger.error(
        `[discord] Error handling /${interaction.commandName}: ${error instanceof Error ? error.message : String(error)}`,
      );
      const replyPayload = {
        content: 'An internal error occurred while executing that command.',
        flags: MessageFlags.Ephemeral,
      } as const;
      if (interaction.replied || interaction.deferred) {
        await interaction.followUp(replyPayload).catch(() => {});
      } else {
        await interaction.reply(replyPayload).catch(() => {});
      }
    }
  });

  await client.login(config.discordToken);

  return {
    async stop() {
      ready = false;
      client.destroy();
    },
    isReady() {
      return ready;
    },
  };
}

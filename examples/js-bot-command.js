// Example: add !poke / !jp / !en to an existing JavaScript chat bot by calling the web API.
// No dependencies (Node 18+ has fetch). Copy this function into your bot and call it from
// your message handler. Change API_URL to your own deployment.
const API_URL = process.env.POKE_API_URL || 'https://your-app.fly.dev/translate';

const COMMANDS = { '!poke': 'auto', '!pkmn': 'auto', '!jp': 'jp', '!en': 'en' };

/**
 * Returns the reply text for a chat message, or null if it isn't a Pokémon command.
 * The API's plain-text replies are already safe to post in chat.
 */
async function pokemonCommandReply(message) {
  const [cmd, ...rest] = message.trim().split(/\s+/);
  const dir = COMMANDS[cmd.toLowerCase()];
  if (!dir) return null;

  const url = `${API_URL}?dir=${dir}&q=${encodeURIComponent(rest.join(' '))}`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (res.status === 429) return 'Pokémon lookup is busy, try again in a minute.';
    return (await res.text()).slice(0, 450);
  } catch {
    return 'Pokémon lookup is unavailable right now.';
  }
}

module.exports = { pokemonCommandReply };

// --- Usage with tmi.js ------------------------------------------------------
// client.on('message', async (channel, tags, message, self) => {
//   if (self) return;
//   const reply = await pokemonCommandReply(message);
//   if (reply) client.say(channel, `@${tags['display-name']} ${reply}`);
// });
//
// --- Quick try from the command line ------------------------------------------
// node examples/js-bot-command.js "!poke ピカチュウ"
if (require.main === module) {
  pokemonCommandReply(process.argv[2] || '!poke pikachu').then((r) => console.log(r));
}

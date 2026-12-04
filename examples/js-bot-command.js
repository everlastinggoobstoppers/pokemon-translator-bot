// Example: add !poke / !jp / !en (Pokémon) and !ac / !acjp / !acen (Animal Crossing) to an existing
// JavaScript chat bot by calling the web API.
// No dependencies (Node 18+ has fetch). Copy this function into your bot and call it from
// your message handler. Set POKE_API_URL to your deployment and POKE_API_KEY to the key you
// were given (keep the key out of your code and out of git, e.g. in your bot's .env file).
const API_URL = process.env.POKE_API_URL || 'https://your-api.example.com/translate';
const API_KEY = process.env.POKE_API_KEY || '';

// Command → [name list, direction]
const COMMANDS = {
  '!poke': ['pokemon', 'auto'], '!pkmn': ['pokemon', 'auto'], '!jp': ['pokemon', 'jp'], '!en': ['pokemon', 'en'],
  '!ac': ['ac', 'auto'], '!acjp': ['ac', 'jp'], '!acen': ['ac', 'en'],
};

/**
 * Returns the reply text for a chat message, or null if it isn't one of the commands above.
 * The API's plain-text replies are already safe to post in chat.
 */
async function pokemonCommandReply(message) {
  const [cmd, ...rest] = message.trim().split(/\s+/);
  if (!COMMANDS[cmd.toLowerCase()]) return null;
  const [set, dir] = COMMANDS[cmd.toLowerCase()];

  const url = `${API_URL}?set=${set}&dir=${dir}&q=${encodeURIComponent(rest.join(' '))}`;
  try {
    const res = await fetch(url, {
      headers: API_KEY ? { Authorization: `Bearer ${API_KEY}` } : {},
      signal: AbortSignal.timeout(5000),
    });
    if (res.status === 429) return 'Name lookup is busy, try again in a minute.';
    if (res.status === 401) {
      console.error('Pokémon API rejected the key: check POKE_API_KEY.');
      return null; // don't post the error in chat
    }
    return (await res.text()).slice(0, 450);
  } catch {
    return 'Name lookup is unavailable right now.';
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

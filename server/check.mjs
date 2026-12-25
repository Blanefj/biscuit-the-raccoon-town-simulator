// About as much to read as one of his real choices, and about as much to say. The start changes so nothing is remembered between goes.
const facts = 'He is a small raccoon who lives in a village. He likes cheese, warm buns and berries, and he has a kite. It is a dry afternoon and he slept well. ';
const times = [];
for (let i = 0; i < 6; i++) {
  const began = Date.now();
  const r = await fetch(`http://127.0.0.1:${process.env.PORT}/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
    messages: [{ role: 'user', content: `Day ${100 + i * 7}. ${facts.repeat(18)} What does he think next? Two short sentences.` }], max_tokens: 60, chat_template_kwargs: { enable_thinking: false } }) });
  if (!r.ok) throw new Error(`his mind answered ${r.status}`);
  const { usage } = await r.json();
  times.push((Date.now() - began) / 1000);
  console.log(`  go ${i + 1}: ${times.at(-1).toFixed(0)} seconds (read ${usage.prompt_tokens}, wrote ${usage.completion_tokens})`);
}
const usual = times.slice(1).sort((a, b) => a - b)[2];
console.log(`Usually ${usual.toFixed(0)} seconds. He needs a choice about every 100, so this is ${usual < 60 ? 'comfortable' : usual < 90 ? 'tight' : 'too slow'}.`);

// Where the exact texts of the library come from: Project Gutenberg books in the public domain.
// from / to: where a recording starts and ends in the book (to is not included); swap: small differences between the page and the voice.
// "# " opens a heading, "~ " a line that only the reader says.
const free = 'This is a LibriVox recording. All LibriVox recordings are in the public domain. For more information or to volunteer, please visit librivox.org.';
const alice = n => `~ Chapter ${n} of Alice’s Adventures in Wonderland, by Lewis Carroll. ${n === 1 ? `${free} Alice’s Adventures in Wonderland, by Lewis Carroll.` : 'This LibriVox recording is in the public domain.'}`;
const kara = n => `~ End of Chapter ${n}. Read by Kara Shallenberg, ${n === 1 ? 'www.kayray.org, in ' : ''}March 2010${n === 1 ? '' : ','} in San Diego, California.`;
const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const tale = (title, next, o = {}) => ({ from: `\n${title}.\n`, to: next ? `\n${next}.\n` : '\n                                * * * * *\n', swap: [[`\n${title}.\n`, `\n# ${title}\n`]],
  before: `~ ${title}, by Oscar Wilde. This LibriVox recording is in the public domain. Recording by Phil Chenevert.`, after: `~ End of ${title}.`, ...o });

export default {
  magi: { url: 'https://www.gutenberg.org/cache/epub/7256/pg7256.txt', parts: [{
    from: 'The Gift of the Magi\n', swap: [['The Gift of the Magi\n\nby O. Henry\n', '# The Gift of the Magi, by O. Henry\n']],
    before: `~ ${free.replace('or to volunteer', 'and to find out how you can volunteer')} Read and recorded by Betsie Bush, Marquette, Michigan, December 2005.` }] },
  wilde: { url: 'https://www.gutenberg.org/cache/epub/902/pg902.txt', parts: [
    tale('The Happy Prince', 'The Nightingale and the Rose', { before: `~ The Happy Prince and Other Tales. ${free} Recording by Phil Chenevert.`, swap: [['\nThe Happy Prince.\n', '\n# The Happy Prince, by Oscar Wilde\n']] }),
    tale('The Nightingale and the Rose', 'The Selfish Giant'),
    tale('The Selfish Giant', 'The Devoted Friend', { swap: [['\nThe Selfish Giant.\n', '\n# The Selfish Giant\n'], [/\n +TRESPASSERS\n\n +WILL BE\n\n +PROSECUTED\n/, '\nTRESPASSERS\nWILL BE\nPROSECUTED\n']] }),
    tale('The Devoted Friend', 'The Remarkable Rocket', { after: '~ End of The Devoted Friend. Read by Phil Chenevert.' }),
    tale('The Remarkable Rocket', '', { before: '~ The Remarkable Rocket, by Oscar Wilde. This LibriVox recording is in the public domain.', after: '~ End of The Remarkable Rocket. End of The Happy Prince and Other Tales, by Oscar Wilde. These stories recorded by Phil Chenevert.' })] },
  alice: { url: 'https://www.gutenberg.org/files/11/11-0.txt', parts: roman.map((r, i) => ({
    from: `\nCHAPTER ${r}.\n`, last: true, to: i < 11 ? `\nCHAPTER ${roman[i + 1]}.\n` : '\nTHE END', before: alice(i + 1),
    after: i < 11 ? kara(i + 1) : '~ The End.\n\n~ That’s the end of Alice’s Adventures in Wonderland, by Lewis Carroll. Read by Kara Shallenberg, www.kayray.org, in March 2010 in San Diego, California.',
    swap: [
      ...(i === 2 ? [[/ {9}“Fury said to a mouse[\s\S]*?to death\.’”\n/, `~ And here the Mouse’s words are printed in a long, snaky line down the page, like a mouse’s tail.\n\n“Fury said to a mouse,\nThat he met in the house,\n‘Let us both go to law:\n_I_ will prosecute _you_.—\nCome, I’ll take no denial;\nWe must have a trial:\nFor really this morning\nI’ve nothing to do.’\nSaid the mouse to the cur,\n‘Such a trial, dear sir,\nWith no jury or judge,\nwould be wasting our breath.’\n‘I’ll be judge, I’ll be jury,’\nSaid cunning old Fury:\n‘I’ll try the whole cause,\nand condemn you to death.’”\n`]] : []),
      ...(i === 9 ? [['\n[later editions continued as follows\n', '\n'], ['\n[later editions continued as follows\n', '\n'], ['tremulous sound.]', 'tremulous sound.'], ['the banquet—]', 'the banquet—']] : [])] })) },
  holmes: { url: 'https://www.gutenberg.org/cache/epub/1661/pg1661.txt', parts: [
    { from: '\nI. A SCANDAL IN BOHEMIA\n', to: '\nII.\n', swap: [['\nI. A SCANDAL IN BOHEMIA\n', '\n# A Scandal in Bohemia\n'], ['\nI.\n', '\n']],
      before: `~ Adventure 1. A Scandal in Bohemia, from The Adventures of Sherlock Holmes, by Sir Arthur Conan Doyle. ${free} Recording by Ruth Golding.`, after: '~ End of Part 1 of Adventure 1, A Scandal in Bohemia.' },
    { from: '\nII.\n\nAt three o’clock', to: '\nII. THE RED-HEADED LEAGUE\n', swap: [['\nII.\n', '\n'], ['\nIII.\n', '\n~ End of Part 2.\n\n# Part 3\n']],
      before: '~ Part 2 of Adventure 1, A Scandal in Bohemia, from The Adventures of Sherlock Holmes, by Sir Arthur Conan Doyle. This LibriVox recording is in the public domain. Recording by Ruth Golding.', after: '~ End of Adventure 1, A Scandal in Bohemia.' }] },
};

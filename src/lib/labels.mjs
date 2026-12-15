const abbreviations = { adcs: 'ADCS', ai: 'AI', c2: 'C2', elf: 'ELF', htb: 'HTB', itc: 'ITC', os: 'OS' };

export function labelFor(identifier) {
  return identifier.split('-').map((word) => Object.hasOwn(abbreviations, word)
    ? abbreviations[word] : word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
}

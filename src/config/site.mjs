export const profile = {
  name: 'Ryan Wong',
  specialty: 'Offensive Security / Security Research',
  interests: ['Linux internals', 'Malware research', 'Penetration testing'],
  intro: "I write about Linux internals, offensive security research, and what I learn from labs and competitions. I also share my photography if you're interested.",
  resume: 'https://drive.google.com/file/d/1Ne614isqQk9a9Hvun7_hFY4T6XewDtlq/view?usp=drive_link',
  links: [
    { label: 'GitHub', href: 'https://github.com/tiredperson47' },
    { label: 'LinkedIn', href: 'https://www.linkedin.com/in/ryan-wong14705/' },
    { label: 'X', href: 'https://x.com/thatguy4705' },
  ],
};

export const blogsPath = '/blogs/';

export const navigation = /** @type {const} */ ([
  { label: 'Overview', href: '/', icon: 'home' },
  { label: 'Blogs', href: blogsPath, icon: 'research' },
  { label: 'Roadmap', href: '/roadmap/', icon: 'roadmap' },
  { label: 'Photography', href: '/photography/', icon: 'photography' },
  { label: 'Résumé', href: '/resume/', icon: 'resume' },
  { label: 'Contact', href: '/contact/', icon: 'contact' },
]);

export const legacySections = {
  research: blogsPath,
  artifacts: '/photography/',
  graph: '/roadmap/',
  payloads: '/resume/',
  settings: '/',
};

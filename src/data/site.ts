// One place for the words and links that appear across the site.
// The hero and contact lines are placeholders written from the resume: rewrite them freely.
export const site = {
  name: 'Aryan Dalvi',
  description:
    'Aryan Dalvi studies Computer Science and Mathematics at NUS. Former SCDF Fire & Rescue Officer. He builds AI tools that take manual work off people.',
  location: 'Singapore',
  // Taken from the resume. Change or remove it here and it updates everywhere.
  email: 'itsaryan2006@gmail.com',
  resumePath: '/resume.pdf',
  resumeUpdated: 'Nov 2026',
  hero: {
    statement: 'I build AI tools that take the manual work off people.',
    intro:
      'Computer Science and Mathematics at NUS on a Smart Nation Scholarship. Before that, two years as a Fire & Rescue Officer at SCDF, where I started writing software for my own crew.',
  },
  contact: {
    line: 'Got a problem that should be a tool, not a spreadsheet? Let’s talk.',
  },
  /**
   * Background music, on by default with a Mute button. Set to null to remove both.
   * Put the file in public/audio/ and fill in the credit the licence asks for.
   */
  music: {
    src: '/audio/octacosa.mp3',
    title: 'Relaxing Lofi – Octacosa',
    artist: 'Sascha Ende',
    license: 'CC BY 4.0',
    href: 'https://ende.app/en/song/13667-relaxing-lofi-octacosa',
  } as null | {
    src: string;
    title: string;
    artist: string;
    license: string; // CC BY 4.0 needs this credit, which the footer shows
    href: string;
  },
  social: [
    { label: 'GitHub', href: 'https://github.com/Aryan-Dalvi' },
    { label: 'LinkedIn', href: 'https://www.linkedin.com/in/aryan-dalvi' },
  ],
};

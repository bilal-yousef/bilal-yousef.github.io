/** Everything personal on the site lives here. Leave a value empty and its place on the page disappears. */
export const site = {
  name: 'Bilal Yousef',
  academicName: 'Belal Kamal Afifi',
  url: 'https://bilal-yousef.github.io',
  title: 'Bilal Yousef, defensive security',
  description:
    'Incident response, digital forensics and detection engineering by Bilal Yousef: certificates, technical writeups and forensic reports.',
  lead: 'I reconstruct intrusions from logs, disks and memory, then write the detections that catch the next one.',
  about: [
    "I'm Bilal. I work on the defensive side of security: incident response, digital forensics and writing detections.",
    'The part I enjoy most comes after the alert. What ran first, what did it touch, and which log or registry key proves it? I practice on Hack The Box and TryHackMe labs, and this site is where I write up what I find.',
  ],
  facts: {
    Focus: 'Incident response and forensics',
    'Latest certificate': 'CCDL1, October 2026',
    Degree: 'B.Sc. Cybersecurity, AAST, 2027',
    Languages: 'Arabic, German, English',
  },
  topics: ['Incident response', 'Digital forensics', 'Detection engineering', 'Network defense'],
  cv: '/Bilal-Yousef-CV.pdf',
  email: 'belalyousef65@gmail.com',
  links: {
    LinkedIn: 'https://www.linkedin.com/in/bilal-yousef-370021332',
    GitHub: 'https://github.com/bilal-yousef',
    Discord: 'https://discord.com/users/1154728854955491378',
    Credly: 'https://www.credly.com/badges/dc6ac7f3-6b0b-4a36-8909-f982cbb36c29/public_url',
  },
} as const;

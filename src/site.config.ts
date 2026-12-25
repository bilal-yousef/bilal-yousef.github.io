import type { UiIcon } from './lib/ui-icons.ts';

/** Everything personal on the site lives here. Leave a value out and its place on the page disappears. */
export const site = {
  name: 'Bilal Yousef',
  academicName: 'Belal Kamal Afifi',
  url: 'https://bilal-yousef.github.io',
  title: 'Bilal Yousef, defensive security',
  description:
    'Incident response, digital forensics and detection engineering by Bilal Yousef: certificates, technical writeups and forensic reports.',
  tagline: 'Defensive security, written down.',

  roles: ['Incident response', 'Digital forensics', 'Detection engineering', 'Network defense'],
  lead: 'I reconstruct intrusions from logs, disks and memory, then write the detections that catch the next one.',

  about: [
    "I'm Bilal. I work on the defensive side of security: incident response, digital forensics and writing detections.",
    'The part I enjoy most comes after the alert. What ran first, what did it touch, and which log or registry key proves it? I practice on Hack The Box and TryHackMe labs, and this site is where I write up what I find.',
    "I'm a Certified CyberDefender (CCDL1), I hold Fortinet NSE 1 to 3, and I finished TryHackMe's SOC Level 1 path.",
  ],

  facts: [
    { icon: 'target-arrow', label: 'Focus', value: 'Incident response and forensics' },
    { icon: 'award', label: 'Latest certificate', value: 'CCDL1, October 2026' },
    { icon: 'certificate', label: 'Training', value: 'SOC Level 1, 65 hours' },
    { icon: 'signature', label: 'Academic name', value: 'Belal Kamal Afifi' },
    { icon: 'school', label: 'Degree', value: '' },
    { icon: 'map-pin', label: 'Location', value: '' },
    { icon: 'language', label: 'Languages', value: '' },
  ] satisfies { icon: UiIcon; label: string; value: string }[],

  /** `loop` picks the small animation: order, recover, threshold or firewall. */
  focus: [
    {
      loop: 'order',
      title: 'Incident response',
      text: 'Put events from every source in order until the attack reads as one story.',
      chips: ['Event logs', 'Timelines', 'MITRE ATT&CK'],
      alt: 'Scattered log lines slide into time order',
    },
    {
      loop: 'recover',
      title: 'Digital forensics',
      text: 'Recover what happened from disk images, registry hives and memory.',
      chips: ['Autopsy', 'FTK Imager', 'Volatility'],
      alt: 'A read head crosses disk sectors and recovers deleted ones',
    },
    {
      loop: 'threshold',
      title: 'Detection engineering',
      text: 'Turn one finding into a query that fires on the next attempt.',
      chips: ['Splunk SPL', 'Sigma', 'YARA'],
      alt: 'Event volume scrolls past and spikes cross an alert threshold',
    },
    {
      loop: 'firewall',
      title: 'Network defense',
      text: 'Write firewall policy that lets the right traffic through and logs the rest.',
      chips: ['FortiGate', 'Firewall policy', 'NSE 1 to 3'],
      alt: 'Packets reach a firewall, some pass and some are turned back',
    },
  ],

  email: 'belalyousef65@gmail.com',
  links: {
    github: 'https://github.com/bilal-yousef',
    linkedin: '',
    credly: 'https://www.credly.com/badges/dc6ac7f3-6b0b-4a36-8909-f982cbb36c29/public_url',
    discord: 'https://discord.com/users/1154728854955491378',
  },
  /** Shown next to the Discord icon with a copy button once filled in. */
  discordUsername: '',
};

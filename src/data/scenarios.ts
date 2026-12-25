/**
 * Incidents replayed by the opening animation. Invented, for illustration.
 * Each event is [hour of the day, source, what happened].
 * Sources: 0 memory, 1 registry, 2 prefetch, 3 event log, 4 browser, 5 network.
 * Keep exactly five events per incident, in time order.
 */
export type IncidentEvent = [hour: number, source: number, text: string];

export const scenarios: IncidentEvent[][] = [
  [
    [9.17, 4, 'Archive downloaded'],
    [10.42, 3, 'Hidden PowerShell started'],
    [11.67, 1, 'Run key written'],
    [15.08, 0, 'Password read from memory'],
    [19.5, 5, 'Data sent to unknown host'],
  ],
  [
    [1.33, 3, 'Password guessing begins'],
    [3.75, 5, 'One login gets through'],
    [5.17, 1, 'New service installed'],
    [8.5, 2, 'Tool run from Temp folder'],
    [13.25, 3, 'Second host reached'],
  ],
];

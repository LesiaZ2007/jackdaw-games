/** One plain line for each option's choices: under the options in the lobby. */
export const optionHelp: Record<string, Record<string, string>> = {
  length: {
    Short: 'One round of matchups, then the final.',
    Standard: 'Two rounds, the second for double points, then the final.',
    Long: 'Three rounds, worth more each time, then the final.',
  },
  timer: {
    Relaxed: 'Two minutes to write, 30 seconds to vote.',
    Quick: '70 seconds to write, 18 to vote.',
    Off: 'No clock. Anyone who’s done can give the rest 20 seconds.',
  },
  prompts: {
    Mixed: 'About one prompt in four is about someone at the table.',
    General: 'Nobody at the table is named.',
    'About us': 'Every prompt before the final is about someone at the table.',
  },
};

import { groundName, venueCity, venueStadium } from "@/lib/venues";

/** What people call the ground, where that isn't just the city. */
const CALLED: Record<string, string> = {
  "Wankhede Stadium": "the Wankhede",
  "Brabourne Stadium": "the Brabourne",
  "Dr DY Patil Sports Academy": "DY Patil",
  "Eden Gardens": "Eden Gardens",
  "M Chinnaswamy Stadium": "the Chinnaswamy",
  "MA Chidambaram Stadium": "Chepauk",
  "Feroz Shah Kotla": "the Kotla",
  "Arun Jaitley Stadium": "the Arun Jaitley",
  "Narendra Modi Stadium": "the Narendra Modi",
  "Sardar Patel Stadium": "the Sardar Patel",
  "Maharashtra Cricket Association Stadium": "Pune's MCA Stadium",
  "Subrata Roy Sahara Stadium": "Pune's Sahara Stadium",
  "Bharat Ratna Shri Atal Bihari Vajpayee Ekana Cricket Stadium": "the Ekana",
  "Kingsmead": "Kingsmead",
  "Newlands": "Newlands",
  "New Wanderers Stadium": "the Wanderers",
  "SuperSport Park": "SuperSport Park",
  "St George's Park": "St George's Park",
  "Green Park": "Green Park",
  "Buffalo Park": "Buffalo Park",
};

const IN_LISTS: Record<string, string> = {
  "Barsapara Cricket Stadium": "Barsapara Stadium",
  "Dr. Y.S. Rajasekhara Reddy ACA-VDCA Cricket Stadium": "ACA-VDCA Stadium, Vizag",
  "Dubai International Cricket Stadium": "Dubai Stadium",
  "Maharashtra Cricket Association Stadium": "MCA Stadium, Pune",
};

/** The name beside a bar, short enough for one line. */
export const groundLabel = (venue: string): string => IN_LISTS[venueStadium(venue)] ?? groundName(venue);

/** "the Wankhede" or "Jaipur". */
export function groundCalled(venue: string): string {
  return CALLED[venueStadium(venue)] ?? venueCity(venue);
}

/** "at the Wankhede" or "in Jaipur". */
export function atGround(venue: string): string {
  const called = CALLED[venueStadium(venue)];
  return called ? `at ${called}` : `in ${venueCity(venue)}`;
}

export const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

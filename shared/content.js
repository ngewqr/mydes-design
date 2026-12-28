// Words and sample projects for the studio site.
// SAMPLE ONLY: the projects below are invented placeholders until real work is supplied.
export const STUDIO = {
  tagline: 'Digital Branding Studio',
  line: 'We shape brands people remember, from the first sketch to the box in their hands.',
  about:
    'MYDES is a digital branding studio. We design the things people pick up, keep and talk about: the box on the shelf, the mark on the door, the character on the cup. Small team, close collaboration, every detail drawn by hand before it goes digital.',
  // One section per service on the home page: [picture, name, headline, text].
  pitches: [
    ['packaging', 'Packaging', 'Packaging people keep.', 'Your box is the first handshake. We design packaging that wins the shelf, feels good in the hand, and stays on the desk long after the product is gone.'],
    ['branding', 'Branding', 'A brand with a voice.', 'Name, logo, colour and type, built as one system, so you look and sound like yourself everywhere: on the shopfront, the feed and the receipt.'],
    ['design', 'Design', 'Every detail, considered.', 'Menus, campaigns, websites and signage, crafted to the last letter and pixel. Clear enough to read in a second, good enough to look at twice.'],
    ['styling', 'Styling', 'Scenes that sell the story.', 'Art direction and set styling for shoots, launches and windows. The light, the props, the mood: everything that makes people stop scrolling.'],
    ['interiors', 'Interiors', 'Rooms that feel like you.', 'Interior styling, not construction. We choose and arrange the furniture, colours, art, textiles, lighting and plants, so your room feels calm, warm and completely yours. Homes first, cafés and shops too. No walls moved, no builders.'],
    ['characters', 'Characters', 'Characters with a heartbeat.', 'Mascots with real personality, ready for cups, stickers, screens and merch, with a set of moods for every season.']
  ],
  workTitle: 'Work we are proud of',
  contactLead: 'Got an idea? Let\'s make it together!',
  email: 'creative@bymydes.com'
};

export const PROJECTS = [
  { slug: 'orchard-tea', title: 'Orchard Tea', kind: 'Packaging', type: 'packaging', year: 2025,
    bg: '#E9DCC6', a: '#B5532F', b: '#2F4A3A',
    text: 'A family of loose-leaf tea tins, each one named for a tree in the orchard. Paper labels, hand-cut type, a lid that clicks.' },
  { slug: 'lumen-bakery', title: 'Lumen Bakery', kind: 'Brand identity', type: 'identity', year: 2025,
    bg: '#F1E3B8', a: '#1F2A44', b: '#D96C3B',
    text: 'A warm, round wordmark for a neighbourhood bakery, with a stamp for every bag and box that leaves the counter.' },
  { slug: 'pip', title: 'Pip', kind: 'Character design', type: 'character', year: 2024,
    bg: '#CFE0D6', a: '#E07A4F', b: '#2B2B2B',
    text: 'A small, curious mascot drawn to live on cups, stickers and screens, with a set of moods for every season.' },
  { slug: 'harbour-coffee', title: 'Harbour Coffee', kind: 'Packaging', type: 'packaging', year: 2024,
    bg: '#1F2A44', a: '#E9C46A', b: '#F4EFE6',
    text: 'Coffee bags that read like harbour charts. One colour per origin, one line of copy per bag.' },
  { slug: 'still-life', title: 'Still Life', kind: 'Styling', type: 'styling', year: 2024,
    bg: '#E8D5CF', a: '#7A3E3E', b: '#C9A227',
    text: 'Art direction and set styling for a ceramics launch: soft light, plaster plinths and very few props.' },
  { slug: 'kite-books', title: 'Kite Books', kind: 'Branding', type: 'identity', year: 2023,
    bg: '#D9E4F0', a: '#C0392B', b: '#1B1A17',
    text: 'A light, upward identity for an independent children\'s publisher, from the spine logo to the shop window.' }
];

// The service names, for the admin's Category suggestions and anywhere else that lists them.
export const SERVICES = STUDIO.pitches.map(([, name]) => name);

// Starter templates, used to seed a new database and the visitor demo.
// Tokens: {{company}}, {{role}}, {{contact}} (first name), {{signal}}.

export const DEFAULT_TEMPLATES = [
  {
    name: "Cold outreach to hiring manager",
    category: "Cold outreach",
    subject: "{{role}} at {{company}}",
    body: `Hi {{contact}},

I noticed {{signal}} and wanted to reach out directly. The {{role}} work at {{company}} lines up closely with what I've been doing.

I'd love to learn what the team is focused on and share how I could help. Would you be open to a 15-minute chat in the next week or two?

Thanks for your time,
Brigid`,
  },
  {
    name: "Referral request",
    category: "Networking",
    subject: "Quick question about {{company}}",
    body: `Hi {{contact}},

I hope you're doing well! I'm applying for the {{role}} role at {{company}} after seeing {{signal}}, and noticed you're on the team.

Would you be comfortable referring me, or sharing any advice on what the team looks for? Happy to send my resume and a short blurb to make it easy.

Thank you so much,
Brigid`,
  },
  {
    name: "Note after applying",
    category: "Follow-up",
    subject: "Just applied: {{role}}",
    body: `Hi {{contact}},

I just applied for the {{role}} role at {{company}} and wanted to introduce myself directly. The work your team is doing lines up closely with what I've been focused on.

If it would help, I'm happy to share more about my background. Thanks for taking a look.

Best,
Brigid`,
  },
  {
    name: "Follow-up after applying",
    category: "Follow-up",
    subject: "Following up: {{role}}",
    body: `Hi {{contact}},

I recently applied for the {{role}} role at {{company}} and wanted to follow up to reiterate my interest.

If it would be helpful, I'm happy to share more about my background or answer any questions. Looking forward to hearing from you.

Best,
Brigid`,
  },
  {
    name: "Thank you after interview",
    category: "Thank you",
    subject: "Thank you",
    body: `Hi {{contact}},

Thank you for taking the time to talk with me about the {{role}} position at {{company}}. I'm even more excited about the opportunity after our conversation.

I'd welcome the chance to keep the conversation going.

Warmly,
Brigid`,
  },
  {
    name: "Congratulate and ask about hiring",
    category: "Network-first",
    subject: "Congrats on the raise, {{company}}",
    body: `Hi {{contact}},

Congratulations on {{signal}}. It's exciting to see {{company}} growing.

I'm exploring my next role and would love to hear how you're thinking about building out the team over the next few months. If it would help, I'm happy to share a bit about my background.

Best,
Brigid`,
  },
];

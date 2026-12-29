import React, { useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import { Choice } from '../components/ui/Chip';
import Screen, { Section } from '../components/ui/Screen';
import { Color, Type } from '../constants/design';
import { PAID_ACTIVITIES } from '../lib/config';

/**
 * Privacy policy, terms and the legal notice French law asks for.
 *
 * Written to describe what the app actually does rather than as boilerplate,
 * because an inaccurate policy is worse than none. It has not been reviewed by
 * a lawyer — see the note at the top of the file in the repository README.
 */

const LAST_UPDATED = '29 December 2026';
const CONTACT = 'dev.be.yassine@gmail.com';

type Clause = { heading: string; body: string[] };

/** Said only when there is something to pay for. */
const ifPaid = (...lines: string[]) => (PAID_ACTIVITIES ? lines : []);

const PRIVACY: Clause[] = [
  {
    heading: 'What we collect',
    body: [
      'Account: your email address and the name you choose. Your password is handled by Firebase Authentication and is never visible to us.',
      'Profile: anything you add, such as a bio, your interests, how you like to go out, and a photo.',
      'What you do in the feed: which activities you were shown, opened, saved and joined, kept with your account and used only to order your own feed. It is deleted with your account.',
      'Events: the events you create, including their location, and the events you join, favourite or are waitlisted for.',
      'Messages: the content of messages you send to other users.',
      'Ratings: the qualities and star ratings you give and receive after an event.',
      ...ifPaid(
        'Payments: if you pay for an event, Stripe processes the card details. We never see or store your card number. We keep a record that a payment happened, its amount, and which event it was for.'
      ),
      'Page views: Vercel Web Analytics counts which pages are visited. It is cookieless and aggregate — the referring site, country, browser and device type, with no persistent identifier and nothing tied to your account.',
    ],
  },
  {
    heading: 'What we do not collect',
    body: [
      'We do not store where you are. If you allow it, your location is used on your own device to sort by distance and is never sent to us. An activity has a location only because its host chose a place for it.',
      'We do not keep what a photo knows about where it was taken: that is removed before it is uploaded.',
      'We do not sell your data, and we do not share it with advertisers.',
      'We do not use advertising trackers, and nothing follows you across other websites.',
    ],
  },
  {
    heading: 'Who can see what',
    body: [
      'Your name, photo, bio, interests, how you like to go out, the activities you have hosted and been to, and what people have said about you are visible to other signed-in members. Your email address is not.',
      'Events are public: anyone can browse them, including people without an account. They say which part of town an event is in, not where. The address is visible to its host and to people with a confirmed place.',
      'Who has a place at an activity, and who has asked for one, is visible to other signed-in members.',
      'Messages are visible only to you and the person you are messaging.',
      'Reports you file are not visible to the person you report. Someone you block is not told, and what you host no longer appears for them while they are signed in.',
    ],
  },
  {
    heading: 'Where your data is held',
    body: [
      `The app runs on Google Firebase (authentication, database and file storage) and is hosted on Vercel, which also provides the page-view analytics.${PAID_ACTIVITIES ? ' Payments are processed by Stripe.' : ''} Map tiles and place search come from OpenStreetMap, which sees the address of a device that looks at the map. Library pictures come from Unsplash. Weather comes from Open-Meteo through our own server, so it learns nothing about you. Emails are sent by Resend.`,
      'Data may be stored on servers outside your country, including in the United States, under those providers’ own data protection commitments.',
    ],
  },
  {
    heading: 'Emails',
    body: [
      'We email you about activities you have a place at: the morning of, when a host answers, if something changes, and how it went. We also email you when someone writes to you. You can turn these off in your profile, or from any of the emails.',
      'The weekly suggestions are sent only if you ask for them, and every one has a link that stops them.',
    ],
  },
  {
    heading: 'Your rights',
    body: [
      'You can see and edit your profile data at any time from the Profile screen.',
      'You can delete your account from your profile, under Delete my account. This removes your profile, your events, your messages, your ratings and your uploaded files. It cannot be undone.',
      'If you are in the EU or UK, you also have the right to request a copy of your data, to object to processing, and to complain to your national data protection authority.',
      `For anything else, contact ${CONTACT}.`,
    ],
  },
  {
    heading: 'How long we keep it',
    body: [
      'Your data is kept while your account exists. Deleting your account removes it.',
      ...ifPaid(
        'Payment records may be retained by Stripe for as long as their own legal and accounting obligations require.'
      ),
    ],
  },
];

const TERMS: Clause[] = [
  {
    heading: 'Using the app',
    body: [
      'You must be 18 or over to use The Third Space.',
      'You are responsible for what you post and for how you behave at events, both online and in person.',
      'Do not post content that is illegal, hateful, harassing, or that impersonates someone else.',
    ],
  },
  {
    heading: 'Meeting people',
    body: [
      'Events are arranged between users. We do not vet organizers or attendees, and we do not verify that an event will take place as described.',
      'Use your judgement when meeting people you do not know. Meet in public where you can, and tell someone where you are going.',
      'You can report an event or a person from the app, and block anyone you do not want to hear from.',
    ],
  },
  {
    heading: 'Organizing an event',
    body: [
      `If you create an event, you are responsible for it: for the accuracy of the details${PAID_ACTIVITIES ? ', for turning up, and for anything you charge' : ' and for turning up'}.`,
      'If you cancel, everyone who joined is notified automatically.',
      'You are responsible for holding the rights to any photo, video or music you upload.',
    ],
  },
  {
    heading: 'Payments',
    body: !PAID_ACTIVITIES ? [
      'Activities are free, and The Third Space takes no payments. Anything you choose to buy on the day, such as a drink or a museum ticket, is between you and whoever sells it.',
    ] : [
      'Prices are in euros. Card payments are processed by Stripe; card details are entered on Stripe\u2019s page and never reach this app.',
      'When you pay to join an activity, The Third Space collects the payment and passes it on to the organizer. Your place is held as pending until payment completes.',
      'If an organizer cancels a paid activity, you are refunded in full. Refunds are made by hand rather than instantly, to the card you paid with; write to the contact address if one has not arrived within a week.',
      'If you leave a paid activity yourself, a refund is at the organizer\u2019s discretion.',
    ],
  },
  {
    heading: 'Ending your account',
    body: [
      'You can delete your account at any time from the Profile screen.',
      'We may suspend an account that breaks these terms or that is reported for harmful behaviour.',
    ],
  },
  {
    heading: 'No warranty',
    body: [
      'The app is provided as is. It is an independent project, not a company, and it may change or become unavailable.',
    ],
  },
];

/**
 * Someone who publishes outside their profession may name their host instead of
 * themselves (law of 21 June 2004, article 1-1, II), provided the host knows who
 * they are. That stops applying the day this becomes a business, or takes money:
 * then it needs a name, an address and a phone number.
 */
const NOTICE: Clause[] = [
  {
    heading: 'Who publishes this site',
    body: [
      'The Third Space is published by a private individual, as a personal project. It is not a business.',
      'Under article 1-1 of the French law of 21 June 2004 on confidence in the digital economy, the details given here are those of the company that hosts it.',
    ],
  },
  {
    heading: 'Who hosts it',
    body: [
      'Vercel Inc., 440 N Barranca Avenue #4133, Covina, CA 91723, United States. vercel.com',
      'Accounts, activities and messages are stored with Google Firebase.',
    ],
  },
  {
    heading: 'Something that should not be here',
    body: [
      `You can report an activity or a person from their page, or write to ${CONTACT}. Say what it is and where, and it will be looked at.`,
    ],
  },
];

const PAGES = {
  privacy: { label: 'Privacy', clauses: PRIVACY },
  terms: { label: 'Terms', clauses: TERMS },
  notice: { label: 'Legal notice', clauses: NOTICE },
};
type Tab = keyof typeof PAGES;

export default function LegalScreen() {
  const asked = String(useLocalSearchParams().tab);
  const [tab, setTab] = useState<Tab>(asked in PAGES ? (asked as Tab) : 'privacy');

  return (
    <Screen
      back
      reading
      title="Privacy and terms"
      belowHeader={
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 8 }}>
          {(Object.keys(PAGES) as Tab[]).map((key) => (
            <Choice key={key} as="tab" label={PAGES[key].label} selected={tab === key} onPress={() => setTab(key)} />
          ))}
        </View>
      }
    >
      <Text style={[Type.small, { color: Color.text3 }]}>Last updated {LAST_UPDATED}</Text>
      {PAGES[tab].clauses.map((section) => (
        <Section key={section.heading} title={section.heading}>
          {section.body.map((paragraph) => (
            <Text key={paragraph} style={[Type.body, { color: Color.text2 }]}>
              {paragraph}
            </Text>
          ))}
        </Section>
      ))}
      <Text style={[Type.small, { color: Color.text3 }]}>
        The Third Space is an independent project. Questions can go to{' '}
        <Text accessibilityRole="link" onPress={() => Linking.openURL(`mailto:${CONTACT}`)} style={{ color: Color.indigoInk }}>
          {CONTACT}
        </Text>
        .
      </Text>
    </Screen>
  );
}

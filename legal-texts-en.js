// Calosport — traduction anglaise des textes légaux, POUR INFORMATION.
// La version française (legal-texts.js) reste la seule qui fait foi.
// LEGAL_EN_FOR = date de la version française traduite ici. Si quelqu'un modifie
// le texte français (et donc LEGAL_UPDATED) sans mettre à jour cette traduction,
// l'anglais n'est plus affiché : c'est le français qui s'affiche, avec un avertissement.
// À faire relire avant une publication sur les stores.

const LEGAL_EN_FOR = "2 janvier 2027";
const LEGAL_EN_DATE = "January 2, 2027"; // date de LEGAL_EN_FOR, en anglais

const LEGAL_EN_NOTICE = `<p class="legal-translation-note"><b>Translation for information — the French version prevails.</b> In case of any difference, only the French text is legally binding.</p>`;
const LEGAL_EN_OUTDATED = `<p class="legal-translation-note"><b>The English translation is being updated.</b> The current (and legally binding) French version is shown below.</p>`;

const LEGAL_POLICY_HTML_EN = `
  <p class="legal-date">Last updated: ${LEGAL_EN_DATE}</p>

  <h4>1. Who is responsible for your data</h4>
  <p>Calosport is published on a non-professional basis by its creator (“the publisher”), who is the controller of your data. For any question or to exercise your rights, write to <a href="mailto:contact@calosport.fr">contact@calosport.fr</a>.</p>

  <h4>2. The data Calosport stores</h4>
  <ul>
    <li><b>Account</b>: email address, password (stored encrypted, unreadable by the publisher), first name, username if you choose one. If you sign in with Google: your name, email address and Google profile photo (no password).</li>
    <li><b>Profile</b>: sex, age, height, weight, activity level, goal, unit, language, theme and reminder preferences.</li>
    <li><b>Notifications</b>: if you turn them on, the technical subscription address of each device (provided by your browser) and the history of reminders sent over the last 7 days.</li>
    <li><b>Tips emails</b>: if you tick the box (optional, never ticked in advance), your choice, its date and the history of emails sent.</li>
    <li><b>Nutrition</b>: meals, foods and recipes you create, favourite meals, water intake, supplements and, if you enter them, your allergies, intolerances or diet (gluten-free, lactose-free, no pork, no tree nuts or peanuts, no eggs, no fish or seafood, vegetarian), and, if you report a mistake on a food in the shared library, that report (food, what is wrong, values you suggest, date).</li>
    <li><b>Training</b>: workouts, exercises, sets, loads, repetitions, perceived effort (RPE), favourite exercises, your weekly stretching goal if you choose one, and, if you choose to rate it when starting a workout, your <b>readiness</b> (sleep, energy and soreness, each from 1 to 5) with any lightening you chose and, if you report them, your <b>pains or injuries</b> (body area, intensity, period). If you do the fitness tests: their date and result (number of push-ups, on your feet or on your knees, plank time, distance run in 12 minutes).</li>
    <li><b>Progress</b>: weigh-ins, body measurements, values from your scale if you log them (body fat, muscle, water, bone), progress photos, sleep, experience points and achievements, and, if you choose to log it, your daily <b>step count</b> (entered by hand, with your goal; Calosport does not connect to your phone or watch to read it). If you turn on the “Mood of the day” card: your <b>mood</b> for each day you log (a level from 1 to 5 and the date, no free text).</li>
    <li><b>Letter to myself</b>: if you write one, its text, its date, the opening condition (target weight or chosen day) and the date you open it. It is saved with your account so you can find it again if you change phones. Your friends never see it. You can delete it at any time; it is also erased with your account.</li>
    <li><b>Social</b>: friends list, reactions and comments, challenges between friends (challenge name, type, dates, participants), live workouts together (invited friend, sets completed during the shared workout, erased at the end), workouts and programs sent to or received from a friend (name, exercises, sets, repetitions, weights if you choose to include them), recipes sent to or received from a friend (name, servings, time, ingredients with their quantities and nutritional values, steps), shopping list shared with friends (list items: name, quantity, aisle, ticked or not), cheers sent to or received from a friend (phrase picked from a list, date, seen or not), people you have blocked (their name and username at the time of blocking, and the date; visible only to you, kept until you unblock them or either account is deleted; the person is not notified).</li>
    <li><b>“Report” messages</b>: if you write to us from the app, the type of message, your text, the date and, for a bug, if you leave the box ticked, a few technical details (version, page, browser, screen size, language). If you report a person or a comment from Social, we also store the person concerned and a copy of the comment. The reported person is not notified by Calosport and does not know who reported them.</li>
  </ul>
  <p>Calosport only stores what you enter yourself. There is no advertising, no advertising tracker and no audience measurement tool, and your data is never sold or transferred.</p>

  <h4>3. Health data</h4>
  <p>Your weight, measurements, photos, sleep, pre-workout readiness, mood of the day, step count, fitness test results, food allergies or intolerances and pains or injuries, combined with your diet and activity, reveal information about your health: the law considers them sensitive data. Calosport only processes them with your explicit consent, asked separately on first use. You can withdraw this consent at any time in Settings → Privacy.</p>

  <h4>4. Why this data is used</h4>
  <ul>
    <li>To provide the service: calculating your goals, tracking, history, statistics, in-app reminders and, if you turn them on, notifications on your device (legal basis: performance of the service you requested; for health data: your explicit consent).</li>
    <li>To run the social features, if you add friends (including challenges between friends and their leaderboard, live workouts together, sending workouts, programs or recipes to a friend and the shared shopping list).</li>
    <li>To read the messages you send us with “Report”, fix problems, protect users against abuse and reply to you if you ask us to (legal basis: our legitimate interest in keeping the app working and protecting its users).</li>
    <li>Sending you Calosport tips and news by email, only if you asked for them (basis: your consent). To choose the right email, Calosport only looks at how you use the app (nutrition, workouts or both), your language, whether a break is in progress, whether you have already logged a meal or a workout, and your last visit. You can stop at any time, in one click at the bottom of each email or in Settings → Notifications.</li>
    <li>To ensure the security and proper functioning of the app.</li>
    <li>To improve Calosport using overall figures: number of sign-ups, of active people, of people using each feature, days and times of use (basis: our legitimate interest in improving the app). These figures are counted from what is already stored, without tracking your browsing. For features related to health or very personal ones, a number below 5 is never shown.</li>
  </ul>
  <p>No automated decision with legal effect is made from your data. Suggestions (calorie goal, recommended load) are simple indicative calculations.</p>

  <h4>5. Who can see your data</h4>
  <ul>
    <li><b>Only you</b>, for your meals, weight, measurements, sleep, step count, readiness, mood, fitness test results, pains or injuries, letters to yourself and photos.</li>
    <li><b>Other users</b> who search for your username see your username and first name. <b>Your friends</b> also see your completed workouts (exercises, volume, duration, calories burned, records), your level and your points. In Settings → Privacy, you choose what your friends see: your workouts, your loads, your records, your level and your points. You can also hide a specific workout: its reactions and comments are then visible only to you. Your weekly training streak is shown to your friends only if you turn it on. A hidden workout still counts towards your points and the score of challenges you have accepted. We store these choices with your account.</li>
    <li><b>Friend code:</b> a random code is created for you. The person you give it to can send you a friend request and sees your first name and username. You can change it at any time.</li>
    <li><b>Against abuse:</b> we keep declined friend requests (31 days at most) and the date of your friend searches (2 days at most), without what you typed.</li>
    <li><b>Comments:</b> they are visible to the workout's owner and their friends. Both the owner and you can delete them.</li>
    <li><b>Participants in a challenge</b> you have accepted see your first name or username and your <b>score</b> over the challenge period: number of completed workouts, number of days with at least one meal logged, litres of water drunk or points earned, depending on the challenge type. Only this number is shared, never the details of your meals or workouts. Until you accept an invitation, nobody sees your score. In a team challenge (2 against 2 or shared goal), participants may not be friends with each other: those who aren't your friends only see your first name or username and your share, a simple number. The invitation tells you this before you accept. The result is saved after the challenge ends; if you leave the challenge or delete your account, your share is erased and only the group or team total may remain, without your name.</li>
    <li><b>The friend you cheer on</b> (“💪 Cheer on” button) sees your first name, name or username, the phrase you picked from a list and the date. If they have turned notifications on, they may receive a notification with your first name or username and that phrase, which can appear on their lock screen. You are not told whether they have seen it or turned these notifications off. Cheers are erased after 8 days at most, if you are no longer friends, or if one of you blocks the other or deletes their account.</li>
    <li><b>The friend you do a live workout together with</b> sees, during that workout only, the sets you complete (exercise name, load and repetitions, or duration and distance for cardio). Nothing else is shared. These shared sets are erased as soon as the workout together ends (one of you leaves or finishes it, or after 3 hours); your sets stay in your history, visible to you alone.</li>
    <li><b>The friend you send a workout or program to</b> ("Send to a friend" button) receives a copy of its name, type and planned duration, and for each exercise: name, muscle, rest time, sets and repetitions (or duration and distance for cardio), and your weights only if you tick "Include my weights". They also see your first name or username. Nothing else is sent: not your notes, the date, your body weight or your meals. Each time, you choose the recipient friend(s) among your accepted friends. The item is erased as soon as one of you deletes it, after 60 days, if you are no longer friends or if one of you deletes their account; a workout your friend has copied into their Sport becomes theirs and stays in their account.</li>
    <li><b>The friend you send one of your recipes to</b> ("Send to a friend" button on one of "My recipes") receives a copy of its name (and its English version if you filled it in), type, number of servings, preparation time, steps and, for each ingredient: name, weight, calories, protein, carbohydrates and fat. They also see your first name or username. Nothing else is sent: not your logged meals, your weight, your goals, or your allergies and diets. Each time, you choose the recipient friend(s) among your accepted friends. The item is erased as soon as one of you deletes it, after 60 days, if you are no longer friends or if one of you deletes their account; a recipe your friend has copied into their recipes becomes theirs and stays in their account.</li>
    <li><b>The friends you share your shopping list with</b> (Recipes page → "🛒 Shopping" → "Share with a friend") see the items on that list (name, quantity, aisle, ticked or not) and can tick, add or remove items. The friend who invites you sees your first name or username, and you see theirs; friends invited to the same list don't see the other guests' names, only how many there are. Nothing else is shared: not your meal plan, your goals, your logged meals or your weight. You choose who to invite among your accepted friends, and a friend only sees the list after accepting the invitation. Sharing stops as soon as the person sharing their list decides so (they keep the list), a friend leaves it (they get their own list back, which is never changed), you are no longer friends or one of you deletes their account.</li>
    <li><b>The publisher</b> has technical access to the database for maintenance and undertakes not to look at your data unless necessary. To manage accounts, the publisher also has a restricted page showing, for the latest sign-ups, the first name, the partly hidden e-mail address, the sign-in method, the sign-up date, how far the sign-up went and the day of the last visit, never your meals, weight, workouts or photos.</li>
    <li><b>Supabase</b>, the provider hosting the database and photos, on servers located in the European Union (Ireland). Supabase is a US company acting as a processor.</li>
    <li><b>Brevo</b>, the French provider that sends the emails related to your account (confirming your sign-up, changing your password) and forwards to us by email the messages you write with “Report”. For account emails, it receives your email address and the content of these messages. If you asked for tips emails, it also receives your email address and the text of those emails, which is the same for everyone who uses the app the same way. For “Report”, it receives the content of your message, the username (or first name) of the reported person and the comment concerned if there is one, and your email address only if you ask for a reply. Calosport never adds your tracking data (meals, weight, workouts). Its servers are located in the European Union. Brevo acts as a processor.</li>
    <li><b>The website host</b>, GitHub, Inc. (88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, United States), receives, as for any website, your IP address when you load the pages.</li>
    <li><b>Google</b>, only if you choose “Continue with Google”: Google knows you are signing in to Calosport and sends us your name, email and profile photo. Calosport does not send any of your tracking data to Google.</li>
    <li><b>Your browser's notification service</b> (Google for Chrome and Android, Apple for Safari and iPhone, Mozilla for Firefox), if you turn on reminders: it delivers the reminder text to your device (for example “Remember to log your weight”), without your weight figures or meals. The only exception: the supplement reminder includes the name and dose you entered (for example “Creatine (5 g)”), which may therefore appear on your lock screen; you can turn this reminder off in Settings → Notifications.</li>
    <li><b>Open Food Facts</b> receives the barcode (and your IP address) when you scan a product, to return its nutritional values. The camera image is analysed on your device and is not sent.</li>
  </ul>
  <p>If you write to us by email or with “Report”, we receive the content of your message, and your address if you write by email or ask for a reply. We use them only to reply to you, fix the problem or handle the report, and we delete them from our mailbox at the latest one year after our last exchange. Our mailbox is hosted by OVHcloud, a French company. Our former address, hosted by Google (Gmail), remains open for messages that still arrive there.</p>

  <h4>6. What is stored on your device</h4>
  <p>Calosport does not use advertising cookies. Your browser only keeps what is needed for the app to work: your sign-in session, your display theme, a few interface settings (hidden reminders, date of the last goal adjustment, language, rest timer sound, this month's stretching counter, and your reference running time if you enter one; these last two are erased when you sign out), if you tap “Garder ce résultat” in the calorie calculator, your answers (sex, weight, height, age, activity, goal), to prefill your sign-up: they are erased as soon as it is finished, or on your first visit after 24 hours; and, so that the app opens even without a network, a copy of the site's pages.</p>
  <p><b>Offline mode</b>: so that you can use Calosport without a network (for example at the gym), your browser also keeps on your device a copy of the latest data you viewed (meals, workouts, weigh-ins…) as well as the meals, workouts, weigh-ins and glasses of water logged without a network (and, if you share a shopping list, a copy of that list and the changes made without a network), until they can be sent once the connection is back. This copy stays on your device, is not shared with anyone and is erased when you log out (Calosport warns you if some entries have not been sent yet) or when another account logs in on the same device. A “Report” message written without a network is kept in the same way until it is sent.</p>
  <p><b>Shopping list prices</b>: if you add the price of an item, it is stored only on your device, with the item's name. It is not sent to Calosport or to your friends. It stays on the device when you log out; it is erased if another account logs in on it, if you close the session remotely, or if you delete your account from that device.</p>
  <p><b>Cycle tracking</b> (optional, off by default): if you turn it on, the period dates you log are stored only on your device. They are not sent to Calosport or to anyone else, and Calosport can neither read nor recover them. They are erased when you log out (Calosport warns you first), if another account logs in on the device, if your session is closed remotely, if you delete your account from that device, or if you tap “Erase everything” in Settings. If you save them to a file, that file is not protected and you are responsible for keeping it. This tracking is neither medical advice nor a method of contraception.</p>

  <h4>7. How long it is kept</h4>
  <p>Your data is kept as long as your account exists. When you delete your account, it is permanently erased, photos included. A pain or injury you report is automatically erased after the end date you chose (at the latest two days later), or as soon as you tap “It's gone”. A shared shopping list is erased from the server as soon as sharing stops; the person who shared it keeps it in their own list. A report about a mistake on a food is linked to your account, read only by the publisher to check the food, and deleted after 12 months or with your account. A message sent with “Report” is linked to your account in our database and deleted 90 days after it was forwarded to us by email (6 months at most if it could not be), or with your account. Your choice about tips emails and their history are kept as long as your account exists; if you stop these emails, your refusal is kept so that we no longer write to you. If the reported person deletes their account, the link to them and the copy of their comment are deleted from our database. An account inactive for two years may be deleted by the publisher.</p>

  <h4>8. Your rights</h4>
  <p>At any time you can:</p>
  <ul>
    <li><b>view and correct</b> your data directly in the app;</li>
    <li><b>get a copy</b>: Settings → Privacy → Export all my data;</li>
    <li><b>withdraw your consent</b> for health data: Settings → Privacy;</li>
    <li><b>stop notifications</b> at any time: Settings → Notifications;</li>
    <li><b>erase everything</b>: Settings → Privacy → Delete my data;</li>
    <li>request the restriction of, or object to, processing by contacting the publisher.</li>
  </ul>
  <p>If you believe your rights are not respected, you can lodge a complaint with the CNIL, the French data protection authority (cnil.fr).</p>

  <h4>9. Security</h4>
  <p>Exchanges with the app are encrypted. Every database table is protected by rules that only allow a user to read and modify their own data. Photos are stored in a private space specific to each account.</p>

  <h4>10. Minors</h4>
  <p>Calosport is reserved for people aged 15 and over.</p>

  <h4>11. Changes to this policy</h4>
  <p>This policy may change. The date at the top of the page shows the version in force. If a change affects the use of your health data, your consent will be asked again.</p>
`;

const LEGAL_TERMS_HTML_EN = `
  <p class="legal-date">Last updated: ${LEGAL_EN_DATE}</p>
  <h4>1. What Calosport is</h4>
  <p>Calosport is an app for tracking diet, workouts and physical progress. It is offered free of charge, on a non-professional basis, by its creator (“the publisher”). By creating an account, you accept these terms.</p>

  <h4>2. Your account</h4>
  <p>You must be at least 15 years old to create an account. You agree to provide a valid email address, keep your password confidential and not share your account. You are responsible for what is done from your account. Let the publisher know if you think someone else has accessed it.</p>

  <h4>3. Calosport is not medical advice</h4>
  <p>Calorie goals, expenditure estimates, load suggestions, programs and weight forecasts are automatic calculations for information only. They do not replace the advice of a doctor, dietitian or sports professional. Seek medical advice before starting a diet or training program, especially if you have a health problem, are pregnant or are a minor. You exercise at your own risk. The suggestion to lighten a workout when your readiness is low is only an aid: if pain is strong or lasts, see a health professional.</p>
  <p>The warnings shown when you report a pain or injury (Training page) are a simple reminder based on the muscles each exercise works: they are neither a diagnosis nor a treatment. If the pain is severe, unusual or lasting, stop the exercise and see a health professional.</p>
  <p>The fitness tests (Training page) are only meant to compare you with yourself: they are not medical examinations. They require significant effort: seek medical advice before doing them if you have a heart condition or high blood pressure, if you are pregnant or have recently given birth, or if you are returning after a long break, surgery or an injury, and stop if you feel pain or unwell.</p>
  <p>The “Mood of the day” card is a simple personal log: it is neither a test nor a diagnosis. If you log the lowest mood several times in a row, the app shows a message with support contacts. This is worked out on your device and no one is alerted. Calosport is not an emergency service.</p>
  <p>The "Allergies and diets" filters and the "Contains" note on recipes are based on the recipes' ingredients: they are an aid, not a guarantee. Shop-bought products may contain other allergens or traces. If you have an allergy, always check the labels and follow your doctor's advice.</p>

  <h4>4. What you may and may not do</h4>
  <p>The app is for personal use only. You agree not to:</p>
  <ul>
    <li>try to access another user's data or bypass the app's protections;</li>
    <li>disrupt its operation, use it in an automated way or extract its data in bulk;</li>
    <li>publish, in your username, name or comments, content that is insulting, hateful, sexual, misleading or unlawful;</li>
    <li>harass other users or impersonate anyone.</li>
  </ul>

  <h4>5. Social features</h4>
  <p>If you choose a username, other users can find you by searching for it and then see your username and name. When you accept a friend request, that person sees your completed workouts (exercises, volume, duration, calories burned, records), your level and your points, and can react to or comment on them. Your meals, weight, measurements, sleep and photos are never visible to others. You can remove a friend at any time.</p>
  <p><b>Challenges between friends</b>: you can challenge your friends (for example, most workouts in a week) or accept a friend's challenge. Participants who have accepted see everyone's score (a simple number: workouts, days with meals logged, litres of water or points), never the details. You can decline an invitation or leave a challenge at any time; the person who created the challenge can delete it. If you delete your account, your participation and the challenges you created are erased.</p>
  <p><b>Live workout together</b>: during a workout, you can invite a friend to train "with you" remotely. If they accept, each of you sees the sets the other completes, live, until the end of the workout. An invitation expires after 15 minutes and a workout together after 3 hours. You can decline an invitation or leave the workout together at any time; leaving or finishing your workout ends it for both of you, and the shared sets are then erased.</p>
  <p><b>Sending a workout or program to a friend</b>: from a workout's details or a program, you can send a copy to one or more of your accepted friends (exercises, sets, repetitions, and your weights only if you choose to). Your friend sees it in Social and can copy it into their Sport; it then becomes their own workout. Only send workouts you have the right to share. A received item can be deleted at any time; it is erased automatically after 60 days.</p>
  <p><b>Sending a recipe to a friend</b>: from one of your recipes ("My recipes" on the Recipes page), you can send a copy to one or more of your accepted friends (name, servings, time, ingredients with their quantities and nutritional values, steps). Your friend sees it in Social and on the Recipes page and can copy it into their recipes; it then becomes their own recipe. Only send recipes you have the right to share (no recipe copied from a book or website without permission). The nutritional values of a received recipe are those entered by your friend: check them if needed. A received item can be deleted at any time; it is erased automatically after 60 days.</p>
  <p><b>Shared shopping list</b>: from the Recipes page → "🛒 Shopping", you can invite one or more of your accepted friends to share your shopping list. A friend who accepts sees the same list as you; everyone can tick, add or remove items, and changes show up for the others. Don't add anything to a shared list that you wouldn't want these friends to see. You can stop sharing at any time and keep your list; a friend can leave it at any time and then gets their own list back. The invitation and access to the list disappear if you are no longer friends or one of you deletes their account.</p>

  <h4>6. Your content</h4>
  <p>The data you enter and the photos you add remain yours. You only authorise the publisher to store and display them in the app to provide the service. The publisher may remove content that does not comply with these terms.</p>

  <h4>7. Service availability</h4>
  <p>Calosport is provided “as is”, with no guarantee of availability or freedom from errors. The app may change, be interrupted for maintenance or be discontinued. Nutritional values come partly from external sources (Open Food Facts) and from your own entries: they may be inaccurate. Remember to export your data if you want to keep a copy.</p>

  <h4>8. Liability</h4>
  <p>To the extent permitted by law, the publisher cannot be held liable for any injury, health problem or data loss related to the use of the app or the guidance it provides. Nothing in these terms limits the rights the law grants you as a consumer.</p>

  <h4>9. Personal data</h4>
  <p>The use of your data is described in the “Privacy policy” section of the settings. You can export all your data and delete your account from the “Privacy” section.</p>

  <h4>10. Closing your account</h4>
  <p>You can delete your account at any time from the settings: your data is then permanently erased. The publisher may suspend or delete an account that does not comply with these terms.</p>

  <h4>11. Changes to these terms</h4>
  <p>These terms may be modified. The date at the top of this page shows the latest version in force.</p>

  <h4>12. Governing law and contact</h4>
  <p>These terms are governed by French law. For any question or complaint, write to <a href="mailto:contact@calosport.fr">contact@calosport.fr</a>.</p>
`;

/* Texte à afficher selon la langue choisie (i18n.js). En français : inchangé.
   Le bloc est marqué "notranslate" pour que le dictionnaire n'y touche pas. */
function legalHtml(which){
  const fr = which === "terms" ? LEGAL_TERMS_HTML : LEGAL_POLICY_HTML;
  if (window.i18nLang !== "en") return fr;
  if (LEGAL_EN_FOR !== LEGAL_UPDATED) return `<div class="notranslate">${LEGAL_EN_OUTDATED}${fr}</div>`;
  const en = which === "terms" ? LEGAL_TERMS_HTML_EN : LEGAL_POLICY_HTML_EN;
  return `<div class="notranslate">${LEGAL_EN_NOTICE}${en}</div>`;
}

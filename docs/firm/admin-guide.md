# Staff admin guide

Written on 2026-12-14 for the admin as built (the retention rule, section 13A, added 2026-12-15). If a screen changes, this guide is updated with it.

This guide explains the firm's staff admin: the private part of the website where we see and work the requests sent through the website's forms. Part 1 is for everyone. Part 2 is for owners only. Part 3 covers a lost phone.

Good to know:

- All times and dates in the admin are US Central time.
- Everything you do in the admin is recorded in the **Audit log**: what you opened, what you changed and when. Nobody can edit or delete those entries.
- Never type a client's SSN, date of birth, bank details or tax details into the admin. Tax documents go through the client portal only.
- Screen text is quoted exactly, so you can match it on screen.

---

# Part 1: For everyone

## 1. Your first sign-in from an invitation

An owner invites you from the Team page, and you get an invitation email.

1. Click the link in the email. A page opens: **"Accept your invitation"**.
2. Click **"Continue"**. Opening the link does not use it up; pressing "Continue" does. If you see "This invitation has expired or was already used. Ask the firm's owner to send a new one.", ask an owner to send it again.
3. On **"Choose your password"**, type it in **"New password"** and again in **"Repeat the new password"**. The rule: "Use at least 12 characters, with upper- and lower-case letters, numbers and a symbol." At most 72 characters. A password that is too easy to guess is refused.
4. Click **"Save password"**.
5. On **"Set up your authenticator"** (done once; each sign-in then needs your password and a 6-digit code from your phone):
   1. Install an authenticator app on your phone (any app that shows 6-digit time-based codes).
   2. Scan the QR code with the app.
   3. Can't scan it? Click **"Copy key"** and type that key into the app instead.
   4. Type the 6-digit code from the app into **"6-digit code"** and click **"Turn on and continue"**.
6. You are now in the admin.

The screen also says: "If you scanned an earlier code for this site, delete that entry in the app: only this one works." Each time the set-up screen opens it makes a new QR code, so only the newest entry works.

If the firm's sign-in rule is "Optional for staff" (section 12), staff go straight in after saving the password, and see a reminder to set up an authenticator (section 10).

## 2. Signing in

1. On **"Staff sign-in"**, type your work email in **"Email"** and your password in **"Password"**.
2. If a **"Security check"** shows, complete it.
3. Click **"Sign in"**.
4. On **"Enter your code"**, type the current 6-digit code from your app and click **"Verify"**.

The code screen also has **"Use a different account"** (signs you out) and the line "Lost your phone? Contact the firm's owner to reset your authenticator." (see Part 3).

A sign-in lasts at most 8 hours. Then you sign in again.

**Forgot your password?**

1. On the sign-in page, click **"Forgot your password?"**.
2. Type your email, complete the security check if shown, and click **"Send the link"**.
3. You always see: "If that address has an account, an email is on its way. The link works once."
4. Click the link in the email, then **"Continue"**.
5. If you have an authenticator, enter your 6-digit code first.
6. Choose and save your new password as in section 1.

**What the notices on the sign-in page mean**

| Notice | Meaning |
|---|---|
| "You are signed out." | You clicked "Sign out". |
| "Your sign-in timed out. Please sign in again." | Your 8 hours ended, or your session ended while you worked. |
| "You were signed out after 60 minutes without activity. Please sign in again." | The idle sign-out ran (section 3). |
| "Your password is saved." | Sign in with your new password. |
| "That link has expired or was already used. Sign in, or request a new reset email." | The email link no longer works. |
| "This account does not have access to the admin." | Your account is not on the team. Ask an owner. |
| "Too many attempts. Wait a few minutes and try again." | Too many tries in a short time. |

## 3. The idle sign-out

So that client details do not stay on an unattended screen:

- After **58 minutes** without activity, a box opens: **"Are you still there?"**, counting down the last 2 minutes.
- **"Stay signed in"** keeps you working (closing the box does too). **"Sign out now"** signs you out.
- At **60 minutes** without activity you are signed out, and the sign-in page shows the idle notice.

Activity means a click, a tap, a key press or the scroll wheel, in any admin tab of the same browser. Moving the mouse alone does not count. Once the box is open, only its buttons keep you signed in. A tab asleep in the background signs out as soon as you return to it after the limit.

To sign out yourself, click **"Sign out"** under your name in the menu.

## 4. The menu

On a computer the menu is on the left; on a phone, tap **"Open the menu"**. Under the items: your name, your role ("Owner" or "Staff") and **"Sign out"**.

- Everyone sees: **Dashboard**, **Leads**, **Visitors**, **My activity**, **Settings**.
- Owners also see: **Audit log** and **Team**.

## 5. The Leads list

Open **Leads**. Each row is one request. Columns: **Received**, **Name**, **Contact**, **Request**, **Person**, **Follow-up**, **Status**. Click a name to open the lead.

**Ready-made views** (links at the top):

| View | What it shows |
|---|---|
| **"All leads"** | Every lead. |
| **"My leads"** | Leads given to you, whatever their status. |
| **"Unassigned"** | Leads given to no one, except Closed and Spam. |
| **"Overdue"** | Follow-up date before today, except Closed and Spam. |
| **"Booked this week"** | Booked now, and moved to Booked since Monday of this week. |

**Search.** Type in **"Search"** and click **"Search"**. It looks in the name, email, company and phone number (type at least 3 digits; spaces and dashes do not matter). Your search words are not stored in the Audit log.

**Filters.** Click **"Filters"**, choose, then click **"Show"**. **"Clear the filters"** removes them. Filters work together with the view.

- **"Status"**: New, Contacted, Booked, Closed or Spam.
- **"Form"**: "Contact form", "Home page form" or "Call-back request".
- **"Service"**: the services that appear on leads.
- **"Person"**: "Anyone", "Not assigned", or one team member.
- **"Received from"** / **"Received to"**: the From date must be on or before the To date.

**Rows per page:** 10, 20 (the default) or 30.

**Sorting.** Click a column heading (Received, Name, Person, Follow-up, Status); click again to reverse. The list starts newest first. On a phone, use the **"Sort by"** links.

**Tags:** **"Before"** under a name means an earlier request has the same email or phone number. **"Due today"** or **"Overdue"** appear next to a follow-up date.

**Changing several leads at once**

1. Tick the leads. The box in the heading row ticks every lead on the page (on a phone: **"Select all on this page"**).
2. A bar appears, for example "3 leads selected".
3. **"New status"**: choose one, or leave **"Keep the status"** to leave each lead's status unchanged. If you choose Closed, also choose an **"Outcome"**: "Became a client", "Not a fit" or "No reply".
4. **"New person"**: choose **"Me"**, **"No one"** or a team member, or leave **"Keep the person"** to leave each lead's person unchanged.
5. Click **"Apply"**. You see, for example, "3 leads changed." Leads given to a team member other than you send them one email for the whole change (section 6, "The email to the person").

You must change the status, the person or both. At most 30 leads at a time. It is all or nothing: if one lead cannot be changed, nothing changes and the bar says why. **"Clear the selection"** unticks everything.

## 6. One lead

The heading shows "Lead from" and the name, when it was received and who it is assigned to; the status is at the top right. **"All leads"** goes back to the list.

**Details:** form, name, company, email, phone, preferred contact, industry, service, best time to call, how they heard about us, whether they want updates, and the message. "Not given" means they left it empty.

**Quick actions:** **"Call"** opens your phone app; **"Email"** opens your email app; **"Copy number"** copies the phone number ("Number copied.").

**Contacted us before:** other requests with the same email or phone number, with form, date and status. Click one to open it.

**Person.** **"I'll take it"** gives the lead to you in one click (hidden if it is already yours). Or choose someone in **"Person"** ("No one" for nobody) and click **"Save person"**. Giving a lead to someone else sends them a short email (below).

**The email to the person.** When you give leads to someone else (not to yourself, and not to "No one"), the admin sends them one email at their sign-in address, from the website's address. Subject: "A lead was given to you" (or, for several, for example "3 leads were given to you"). It says who gave them, how many, and links to the lead (or, for several, to **My leads**). It holds no details of the lead: "This email holds no details of the lead. Sign in to see them." Each person gets at most one of these emails in 10 minutes; leads given to them in that time show only in the admin. If the email cannot be sent, the change is still saved and the page says so in one line: "The person is saved, but the email telling them could not be sent. Please tell them yourself." (for several leads: "The leads are saved, but…").

**Status.**

1. Choose a **"Status"**.
2. For Closed, answer **"How did it end?"**: "Became a client", "Not a fit" or "No reply". This is required.
3. Click **"Save status"**.

Moving a Closed lead to another status clears its outcome.

**Follow-up date.** Pick a day ("A day in Central time, from today."), up to two years ahead, and click **"Save date"**. **"Clear the date"** removes it. On the day the lead shows "Due today"; after that, "Overdue", until the date changes or the lead is Closed or Spam.

**Log a contact.** "One click logs it. Add a short note first if you like."

1. Optional: type in **"Short note (optional)"** (up to 500 characters). To start from one of the firm's note templates, choose it in **"Start from a template"** and click **"Use"** (see below).
2. Click **"Called, no answer"**, **"Left a voicemail"**, **"Sent an email"** or **"Spoke with them"**.

That one click saves the contact with your name and the time. A New lead moves to Contacted by itself. After "Called, no answer" or "Left a voicemail", a button **"Follow up next business day"** with the date appears: one click sets the follow-up to the next day the office is open (weekends and the firm's closed days are skipped).

**Add a note.** Type in **"New note"** (up to 2,000 characters; a counter shows how many you used) and click **"Add note"**.

**Start from a template.** When an owner has added note templates (section 13), both boxes above have **"Start from a template"**. Choose a template in the list ("Choose a template" means none) and click **"Use"**. The hint says: "Puts the template's text into the box. You can change it before saving." Whatever was in the box is replaced. Change the text if needed, then save as usual. It is saved as an ordinary note with your name: it keeps no link to the template, so a later change or removal of the template does not change it. In the short contact note, the template's line breaks become spaces. The hint says: "Only staff see this note. Do not enter SSNs, dates of birth, bank or tax details." Notes cannot be edited or deleted; to correct one, add a new note. Notes go only if an owner deletes the whole lead.

**Notes and history:** one list, newest first, of every note, contact and change (status, person, follow-up date) and every view, with the time and who did it. Several views in a row by the same person show as one line ("…, 3 times"). Owners also see **"This lead in the Audit log"**.

## 7. Dashboard

The Dashboard opens first. Under the title: "This week: … to …, Central time." (Monday to Sunday).

**Period.** Choose **"30 days"**, **"90 days"** or **"12 months"** for the charts. The cards and "Needs attention" always use this week and today.

**Cards** (leads received this week, by where they are now):

- **New**, **Contacted**, **Booked**, **Closed**: how many of this week's leads have that status now. Closed also shows how many became clients.
- **All leads**: this week's leads, spam not counted.
- **First contact**: the median office hours from a lead arriving to the first logged call, voicemail or email.
- Each card compares with last week. **"View list"** opens those leads.

Office hours are Monday to Friday, 9 a.m. to 5 p.m. Central; the firm's closed days do not count.

**Needs attention.** Each row has a count; open it to see the five that waited longest, and **"See all … in Leads"**. "All clear" means all three are zero.

- **"New for more than one business day"**: still New after 8 office hours, with no contact. Weekends and closed days do not count.
- **"Follow-ups overdue"**: the same leads as the "Overdue" view.
- **"Not given to anyone"**: the same leads as the "Unassigned" view.

**Charts:** "Leads over time", "Status overview", "By form", "By service", "How they heard", and, when the visit counter is on, "Visitors" and "Visitors to leads". Spam is not counted, except in the status overview. Select a column, bar or row to see its leads; **"Show as a table"** shows the numbers.

**Your numbers:** your open leads, overdue follow-ups, follow-ups due today, and contacts you logged this week.

**Per person** ("Owner only"): each member's open leads, overdue follow-ups and follow-ups due today. Staff do not see it.

**Recent leads:** the 10 newest leads, spam not counted. Selecting a bar in "By form", "By service" or "How they heard" narrows this list; remove the filter to go back.

**When the retention rule is on** (section 13A), leads older than the chosen period are deleted every day, so the numbers for past periods (for example "12 months" in the charts) fall over time. A deleted lead is no longer counted anywhere. The Audit log still shows each deletion.

## 8. Visitors

Visits to the website, counted by the site itself, without cookies. Only counts are kept.

The counter may be off. Then the page says: "The visit counter is off. It starts once the firm has updated its Privacy Policy and turned the counter on." The numbers stay at zero until then.

When it is on, choose "Last 7 days", "Last 30 days", "Last 90 days" or "Last 12 months" and read:

- **Visits**: a visit starts when someone arrives from outside the site.
- **People**: each person counted once a day.
- **Page views**: every page opened.
- **Leads per 100 visits**.
- Below: visits per day (or month), "Most viewed pages" and "Where visits come from".

## 9. My activity

What you did in the admin, newest first, 50 a page: **When**, **Action**, **Detail**, **Lead**. Only you and the owners can see it.

## 10. Settings (for everyone)

Under **"My account"**, **"Authenticator app"** shows "On: each sign-in needs a code from your app." or "Off: you sign in with your password alone."

**Change your password** (needs an authenticator):

1. Type the current 6-digit code from your app.
2. Type the new password in **"New password"** and **"New password again"** (12 to 72 characters).
3. Click **"Change the password"** ("Your password is changed.").

The code is asked every time. Without an authenticator, sign out and use "Forgot your password?" instead.

**The authenticator, on or off:**

- Owners: "Owners always use an authenticator." It cannot be turned off.
- Rule "Required for everyone": nobody can turn it off.
- Rule "Optional for staff": staff may type a current code and click **"Turn off the authenticator"**, or, without one, click **"Set up an authenticator"**, scan the QR code and enter the code.

**The reminder.** Staff signed in without an authenticator see: "Your account has no authenticator app. Setting one up protects the firm's client information." Click **"Set up an authenticator"**, or **"Remind me next week"** to hide it for 7 days.

---

# Part 2: For owners only

Many actions below ask for a fresh 6-digit code: see section 17.

## 11. Team

**Team** lists everyone who can use the admin, and everyone who could before: **Name**, **Email**, **Role**, **Authenticator** ("Set up" or "None"), **Last sign-in**, **Status**, **Actions**. Your row says "(you)". Every change is recorded in the Audit log.

Status words: "Active", "Invitation sent", "Removed", "Sign-in blocked", "Sign-in not blocked yet".

**Invite a person**

1. Click **"Invite a person"**.
2. Fill in **"Full name"** (as it should appear in each lead's history), **"Email"** and **"Role"** ("Staff" or "Owner").
3. Enter a code if asked and click **"Send the invitation"**.

They show as "Invitation sent" until they accept. An address that was on the team before brings back the same account.

**An invitation not yet accepted:** **"Send the invitation again"** sends a new email (the earlier link stops working). **"Withdraw the invitation"** stops the link and takes them off the team; you can invite the address again later.

**Change role.** Click **"Change role"**, choose, and click **"Save the role"**. Owners can do everything, including the team, the Audit log and the firm's settings; staff work the leads. The firm always keeps at least one owner: a change that would leave none is refused.

**Remove a person** (for example, someone who left)

1. Click **"Remove"** in their row.
2. Give a **"Reason"** of 10 to 300 characters, for example "Left the firm". No personal details.
3. Enter a code if asked and click **"Remove"**.

Their access ends at once on every device, and their sign-in is blocked. Their account and history stay, so they can be restored. You cannot remove yourself or the last owner.

Their leads keep their name. The **"Person"** filter lists current team members only, so it is easiest to do this first, before you remove them: on **Leads**, choose them in "Person" and give their open leads to someone else (the bulk change helps). After the removal, sort the list by **Person** to find their leads.

**Restore.** Click **"Restore"** in a former person's row, choose the role, and click **"Restore"**. They return with the same account and history, and their sign-in is unblocked. If they never accepted the first invitation, it is sent again.

**Block and unblock messages.** If blocking does not work at first, you see "…Their sign-in could not be blocked yet. Use "Block sign-in" to try again." Their access has still ended. Click **"Block sign-in"** in their row, give the reason again, and confirm. If a restore leaves the sign-in blocked, you see "…Use "Unblock sign-in" to try again."; click **"Unblock sign-in"** and confirm.

**Reset an authenticator** (lost or replaced phone). Click **"Reset authenticator"**, enter a code if asked, and click **"Reset the authenticator"**. Their authenticator is removed and all their sessions end; at their next sign-in they set up a new one. The button shows only for other people who have an authenticator: an owner cannot reset their own here. The firm must keep at least one owner with an authenticator. Read Part 3 first.

## 12. Settings: the firm's sign-in rule

In **Settings**, below "My account", owners see **"The firm's sign-in rule"** and the rule "In effect now".

- **"Required for everyone"**: every sign-in needs the password and a code. Recommended, and the starting rule.
- **"Optional for staff"**: staff without an authenticator may sign in with a password alone. Owners, and anyone who set one up, still need the code.

To change it:

1. Choose the rule.
2. Read **"Before you change this"**. It explains that the FTC Safeguards Rule asks firms holding customer financial information to use multi-factor authentication, and that a password alone may not meet that rule or the firm's written information security plan. Check with the person responsible for information security first.
3. Tick **"I have read this warning."** (needed for any change).
4. Enter a code if asked and click **"Save the rule"**. It applies from the next page anyone opens.

## 13. Settings: note templates

Below the sign-in rule, owners see **"Note templates"**: short texts any team member can put into a note or a contact note on a lead's page (section 6). Only owners can change the list; no fresh code is asked for. The page says: "Do not put client details in a template: no names, contact details, amounts or tax information. Every team member can read the list."

The list starts empty ("No templates yet.") and holds at most 20; a line such as "3 of 20 templates." shows how many there are.

**Add one.** Under **"Add a template"**, type a **"Title"** (up to 60 characters, on one line; it is what people choose from on a lead's page) and a **"Text"** (up to 500 characters; what goes into the box). Click **"Add the template"**. When the list has 20, the page says "The list is full. Remove a template to add another." instead.

**Change or remove one.** Click **"Change or remove"** under the template. Change the title or text and click **"Save the change"**, or click **"Remove the template"** ("Notes already written with it stay as they are.").

Each add, change and removal is in the Audit log ("Added a note template", "Changed a note template", "Removed a note template"). The log records which template, not its title or text.

## 13A. Settings: keep form requests (the retention rule)

Below the sign-in rule, owners see **"Keep form requests"**: how long the website keeps a form request (a lead). Staff do not see this part. The page shows the rule **"In effect now"**, how many leads the next daily run would delete (and on which day), and when the oldest lead was received.

The choices: **"Off (nothing is deleted automatically)"** (the starting rule), **"12 months"**, **"24 months"** or **"36 months"**. The firm's answer is 1 year (D54), so the owner is expected to choose 12 months after launch.

When a period is set, the daily job deletes every lead received longer ago than that, **whatever its status**, oldest first:

- at most 200 leads a day;
- never on the day the rule is turned on or changed: the first deletion, if any, is in the next day's run;
- each deleted lead is gone for good, with its notes, exactly as when an owner deletes it (section 14);
- the Audit log keeps one row per lead: its form and received date, the reason "the firm's retention rule", and the person **"The retention rule"**. No name or contact details;
- the Dashboard's numbers for past periods fall (section 7);
- on Mondays, the record email has one more line: how many leads the rule will delete in the coming week.

To change it:

1. Choose the period, or Off.
2. Read **"What happens"**.
3. Enter a code if asked and click **"Save the rule"**. The page says the rule is saved and nothing is deleted today.

Each change is in the Audit log ("Changed the retention rule", for example "Off to 12 months").

## 14. Deleting leads

Owners only, for a duplicate, a test or spam. **It cannot be undone.**

- One lead: on its page, click **"Delete this lead"**.
- Several: in the Leads list, tick up to 30 and click **"Delete"** in the bar.

In the dialog:

1. Write a **"Reason"** of 10 to 300 characters (no names or contact details).
2. In **"Type DELETE to confirm"**, type DELETE.
3. Enter a code if asked.
4. Click **"Delete for good"** (it works only once DELETE is typed).

The lead and its notes are removed for good. The Audit log keeps which lead it was (form and received date), who deleted it, when, the reason, and how many notes were removed. No name or contact details.

## 15. Export (CSV)

1. On **Leads**, set the view, search and filters. The file holds every lead they show, on every page.
2. Click **"Export CSV"**. The dialog shows how many leads will be in the file.
3. Answer **"Why are you exporting?"** in 10 to 300 characters, for example "Monthly backup". No names or contact details.
4. Enter a code if asked and click **"Download the file"**.

The file (for example `leads-2026-12-14.csv`) has: Lead ID, Received, Form, First name, Last name, Company, Email, Phone, Preferred contact, Industry, Service, Best time to call, Heard about us, Wants updates, Message, Status and Staff note. "Staff note" holds only the single note carried over from the old admin; timeline notes, person and follow-up date are not included. The file holds client contact details: keep it safe and delete it when done.

The Audit log records who exported, when, the view and filters, whether a search was used (not the words), the number of rows and your reason.

## 16. The Audit log

Every view, export and change in the admin, by everyone, newest first, 50 a page: **When**, **Person**, **Action**, **Lead**, **Detail**. **"Open lead"** opens a lead that still exists.

**Filters:** **"Person"** ("Everyone" or one person), **"Action"** ("Every action" or one kind), **"From"**, **"To"**. Click **"Show"**; **"Clear the filters"** removes them.

**One lead's entries:** from a lead's page, click **"This lead in the Audit log"** ("Showing the entries for one lead."). **"Show every lead"** goes back.

**Download CSV:** set the filters, click **"Download CSV"**, enter a code if asked, and click **"Download the file"**. The file holds the entries the filters show, newest first, up to 20,000; if more match, a note asks for a shorter date range. No reason is asked; the download is recorded.

**"Check the record":** checks every entry against the one before it (a few seconds). You should see "The record is complete: …" and a matching line for the notes, with the newest fingerprint. A message starting "Warning:" means tell the owner and the IT contact the same day.

**The Monday record email and "Compare a fingerprint":** every Monday the website emails the address the firm chose, with numbers and fingerprints only (no client data). Keep these emails. To compare:

1. Under **"Compare a fingerprint"**, type the **"Entry number"** and **"Note number"** from the email.
2. Click **"Find the fingerprints"**.
3. Each fingerprint must match the email. If one differs, tell the IT contact the same day.

## 17. When a fresh 6-digit code is asked for

The dialog says: "For your safety, enter the 6-digit code from your authenticator app. It is not asked again for 5 minutes." The database requires a code from the last 5 minutes for:

1. Deleting leads.
2. Exporting leads.
3. Downloading the Audit log.
4. Inviting a person.
5. Changing a role.
6. Removing a person, and "Block sign-in".
7. Withdrawing an invitation.
8. Sending an invitation again.
9. Restoring a person, and "Unblock sign-in".
10. Resetting an authenticator.
11. Changing the firm's sign-in rule.
12. Changing the retention rule ("Keep form requests").

If your last code is recent, no code box shows. If it is older, the box shows; left empty, you see "Your last code is more than 5 minutes old. Enter a new code from your authenticator app." Each new code starts a new 5 minutes.

Separately, changing your own password and turning off your own authenticator (Settings) ask for a code every time.

---

# Part 3: A lost phone

There are no backup codes. An owner resets the authenticator. Never do it on a request that came only by email or chat.

**The person who lost the phone**

1. Tell an owner by phone or in person.
2. Wait for the owner to call you back on the number the firm already has for you.
3. Once the owner confirms the reset, sign in with your email and password. If the lost phone held your saved password, first choose a new one with **"Forgot your password?"**.
4. On the set-up screen, scan the new QR code with the app on your new phone and enter the code.
5. Delete any old entry for this site in your app.

**The owner**

1. **Call the person back** on the number the firm already has for them, not a number given in the request. If you cannot confirm it is them, stop.
2. In **Team**, click **"Reset authenticator"** in their row, enter your code if asked, and confirm. You see "Authenticator reset. They set up a new one at their next sign-in." Their sessions have ended everywhere.
3. In the **Audit log**, choose them in "Person" and review the last 14 days. Anything they do not recognise (a view or export after the loss) may be an incident: follow the firm's written information security plan the same day.
4. Click **"Check the record"** and confirm the record is complete.

**If an owner loses their phone:** another owner resets it the same way. If the firm has only one owner, contact the IT contact or developer, who has a separate procedure.

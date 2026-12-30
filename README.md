# Automatio for FOSSBilling

Ask an AI agent beside a support ticket. It opens real web pages, answers with the addresses it used, and you keep the answer as an internal note on the ticket.

![An answer below a ticket](docs/answer.png)

- **Ask a question**: `Which DNS records does Google Workspace need for mail?` The button "Add the subject" puts the subject of the ticket into the question.
- **Check a text**: paste your reply, and the agent says which statements public sources confirm.
- **Read a page**: get the text of a public page.
- **Save as internal note**: only your staff sees it, with its sources. The client gets nothing from the agent.

## Install

For FOSSBilling 0.8.9 or later.

1. In FOSSBilling open **Extensions**, find Automatio and install it. Or download `Automatio-1.0.0.zip` from the [releases](https://github.com/automatio-co/fossbilling-automatio/releases/latest), unpack it into `modules/Automatio` and activate it under **Extensions**.
2. Make a key at [automatio.ai](https://automatio.ai/integrations?tab=api-keys): tick "Agent runs", limit it to "Web & SEO" and "Browser", and set a spend budget. An account is free to start with 1,000 credits, no card. Paid plans start at $18 a month ([prices](https://automatio.ai/pricing)).
3. Open the settings of the extension, paste the key and press "Check and save". The check is free.
4. Open a support ticket. The panel stands below it. A question can take a few minutes, and the panel shows the credits it used.

![The settings](docs/settings.png)

## Who may use it

Super administrators at once. For other staff, tick **Ask Automatio** in the permissions of their group. They also need the right to view support tickets, and to save a note the right to manage them. Only staff who may manage the settings of this extension reach the key.

## What is sent

Only what a person writes in the panel goes to Automatio, not the ticket. "Add the subject" puts the subject into the box, where you can change it before you send it. The key is stored encrypted with the secret of your installation and is never sent to the browser. See [privacy](https://automatio.ai/privacy).

The answer is written by an AI agent. Check it before you use it.

## Remove

Deactivate the extension and the panel is gone, the key stays. Uninstall it and the key is deleted too. Notes stay.

## Work on it

`php build.php` makes the zip file from `src`. `tests/browser.mjs` activates it in a real FOSSBilling in a real browser and works it there, with `tests/fake-api.mjs` in place of Automatio. See `.github/workflows/ci.yml` for the steps.

Help: support@automatio.ai or an [issue](https://github.com/automatio-co/fossbilling-automatio/issues). Licence: MIT. Automatio OÜ, Tallinn, Estonia.

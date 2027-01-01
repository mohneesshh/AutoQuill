# AutoQuill

AutoQuill is a browser extension that helps fill web forms using your saved profile and reusable answers. Review suggestions before filling; the extension never submits forms.(2027)

## Requirements

- Node.js 18+ and npm
- Chrome or another Chromium-based browser

## Build

From the project directory, install dependencies and build the extension:

```sh
npm install
npm run build
```

The build output is written to `dist/`.

## Run

Load the built extension in Chrome or Edge:

1. Open `chrome://extensions` or `edge://extensions`.
2. Enable **Developer mode**.
3. Select **Load unpacked** and choose this project's `dist/` folder.
4. Optionally pin AutoQuill from the browser's Extensions menu.

## Use

1. Open the AutoQuill toolbar button and select **Dashboard** to add profile details and saved answers.
2. On a form page, open the toolbar button and select **Review & Fill on This Tab**, or press `Alt+Shift+F`.
3. Review or edit the suggestions, select the fields to fill, then choose **Fill Selected**. Submit the form yourself when ready.

The [question-bank-sample.txt](question-bank-sample.txt) shows how to write your own question bank using `Question:`, optional `Alternative wording:`, and `Answer:` entries. Add entries in Dashboard > **Answer Bank**. For bulk import, save the question bank as PDF or DOCX and use **Upload PDF / DOCX**; TXT files are provided as a format example.

## Tests

Run the test suite with:

```sh
npm test
```

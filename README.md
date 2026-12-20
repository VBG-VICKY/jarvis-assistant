# JARVIS

JARVIS has a browser version in `public/` and an Android-native prototype in `android/`.

## Public install link

After GitHub Pages deployment completes, install/share the PWA at https://vbg-vicky.github.io/jarvis-assistant/. Anyone with the link can open it and add it to their phone's home screen. This public static deployment provides the app shell only; AI replies and Google integrations need a separately hosted, configured backend. Do not put API keys or OAuth secrets in this repository.

## Install JARVIS on your phone

The browser version is an installable PWA. Open the HTTPS JARVIS link in Android Chrome and tap **Install JARVIS** (or use **⋮ > Install app**). On iPhone, open the link in Safari, tap **Share > Add to Home Screen**. It launches in a standalone app window and caches the app shell for offline use. It is not a native APK; browser microphone/background restrictions still apply.

Chat history is stored locally in the browser on that device. The chat interface can send conversation context to a configured OpenAI-compatible backend; without that backend and its server-side `OPENAI_API_KEY`, it cannot generate ChatGPT-style AI answers. The public GitHub Pages build is static and does not include that backend.

## Browser wake mode

The browser app defaults to **Telugu** for speech recognition, AI replies, and speech output; choose English in Settings to switch. In Settings, **Spoken voice** prefers a male-labeled voice from the browser's installed voices and lets you choose another listed voice. Voice catalogs do not consistently expose gender, and a male-sounding Telugu voice may not be installed; JARVIS falls back to the device's available voice. Enable **Wake mode**, grant microphone access, and say “Hey Jarvis” followed by your request. Saying only “Hey Jarvis” makes it answer “Yes?” and then listen for a request. Browser wake mode does not identify the speaker; anyone nearby can trigger it and it is not a voice lock. Voice commands “open Instagram” and “open YouTube” navigate to those services; Android may open the installed app if its link handling is enabled. To make a reel caption, attach a video, ask JARVIS to write a caption, then use **Share caption + media** on its reply and choose Instagram. The destination app still controls its posting flow and asks you to review/post. Telugu recognition and speech output depend on browser support and Telugu speech services/voice data installed on the device. Browser speech-recognition services may process audio outside the device. Mobile operating systems can suspend pages in the background. **The web app cannot listen while the phone is locked; screen-off wake requires installing the native Android app and starting its microphone foreground service. No Android APK has been built or installed yet.**

The browser app caches its screen for offline opening after its first successful load and offers local time/date/basic help responses. General AI replies still require internet and a configured AI API key. Browser microphone recognition can also require the network and supported browser services. The Android prototype runs its Vosk speech model on-device, can open installed apps, and answers local time/date questions offline; general AI chat still needs the server connection. This is not a fully offline general-purpose AI.

## Android prototype

Open the `android/` directory in Android Studio, install Android SDK 35 when prompted, sync Gradle, then choose **Build > Build APK(s)**. Install the generated debug APK from `android/app/build/outputs/apk/debug/` on your Android phone.

The app's **Start hands-free listening** button starts a microphone foreground service, holds a partial wake lock, and displays an ongoing notification. After starting, you can minimize the app or turn off the screen; the service listens locally for “Hey Jarvis” or a clap, then sends recognized commands to the configured JARVIS server and reads the reply aloud. The Vosk speech model downloads on first use and runs on-device; the recognized command is sent to the server. Keep JARVIS battery use unrestricted for best-effort listening. Android may still stop the service, and it must be started again after a phone reboot. The browser version cannot listen reliably while backgrounded or screen-locked.

The current server URL is prefilled in the app and can be changed there. Chat replies require `OPENAI_API_KEY` in the server's `.env`; keep this key on the server and never put it in the Android app. The prefilled development server URL is not a permanent hosting guarantee; use a stable, always-on HTTPS deployment for dependable access.

## Gmail and Google Calendar

The web app includes an explicit Google OAuth connection, Gmail send form, and Calendar event form. Before connecting:

1. In Google Cloud Console, create a project, enable the Gmail API and Google Calendar API, and configure the OAuth consent screen. Add your Google account as a test user while the app is in testing.
2. Create an OAuth client of type **Web application**. Add the exact HTTPS callback URL (`https://YOUR_STABLE_HOST/api/google/callback`) as an authorized redirect URI.
3. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI` in the server's `.env`, then restart the server. Never put the client secret in browser code or send it in chat.
4. Open JARVIS Settings, choose **Connect Gmail & Calendar**, and approve the requested `gmail.send` and `calendar.events` access in Google's consent screen.

After connecting, the settings forms can send an email or create a calendar event when you submit them. OAuth tokens are held in server memory for this prototype; restarting the server requires reconnecting. Use a stable HTTPS deployment and a secure persistent token store before relying on this for production. Google may require OAuth verification before allowing users beyond the configured test users.

## Sharing and app integrations

The Android app's share controls can pass text and a selected photo/video to the system app chooser, WhatsApp, Instagram, or YouTube when the installed app accepts that content type. Voice commands “open Instagram” and “open YouTube” launch those apps while JARVIS is visible; when it is backgrounded, Android shows a notification that you tap to open the app. You still review and complete shares in the destination app. This does not sign JARVIS into those accounts or silently send/post content.

There is no universal permission that connects JARVIS to every app. To share text/photos/videos, install the destination app, choose its **Share to...** button or **Share with any installed app**, then complete the action in that app.

For JARVIS to act inside an app without opening its share flow, each service needs a separate integration:

1. Check that the service offers an official API for the action you want.
2. Register an app with that service and configure its OAuth/login and allowed permissions.
3. Implement a server-side connector for that API; keep tokens and credentials on the server, not in the Android APK.
4. Add a confirmation step that shows the recipient and content before sending.

Some services restrict automation. YouTube uploads require a separate YouTube Data API integration and Google OAuth scope. Instagram publishing requires a Meta app and an eligible Professional (Business/Creator) account; personal accounts do not have the same publishing API. WhatsApp automated sending generally requires its approved Business Platform; regular personal accounts don't provide a general-purpose send API. These YouTube/Instagram/WhatsApp API integrations are not implemented yet; they need provider credentials and account authorization. Android SMS apps normally open a compose screen for the user rather than permitting silent sends.

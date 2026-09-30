# Black whole.online

Platform

Theme & Vibe: Ultra-modern, premium dark mode (deep black #0A0A0A), sleek, and heavily reliant on smooth micro-interactions and animations.

Core Application Flow & Requirements:



Authentication Page (Initial Screen):

Create a clean, minimalist dark-themed login screen.

Include a glowing, futuristic logo for "Cosmic AI".

Include a "Continue with Google" button with the Google icon.

Include a standard Email and Password login form with a "Sign In" and "Sign Up" toggle.

The Home Page (The Prompt Interface):

Background: Deep black with a very subtle, slowly moving, animated background effect (like a faint cosmic dust or glowing gradient mesh) that feels premium but not distracting.

Navigation: Top right corner must have a circular user Profile Icon. Clicking this icon should open a dropdown menu with a link to the "Settings" page.

Centerpiece: A large, centered, highly polished "Prompt Bar". It should have a subtle glowing border when focused.

Below the prompt bar, include 3-4 clickable suggestion chips (e.g., "Build a SaaS dashboard", "Create a landing page").

The Workspace Page (The Builder Interface):

When a prompt is submitted on the Home Page, smoothly transition to the Workspace Page.

Layout: A 50/50 split-screen layout.

Left Side (Chat & Agent Panel): A chat interface where the user converses with Cosmic AI.

Right Side (Live Preview & Code): An embedded iframe/preview window displaying the live web app being built, with a toggle to view the generated source code.

The "Cosmic AI" Agent Behavior & UI Animations (Crucial):

Thinking State: When a user sends a prompt, trigger a smooth, animated "Thinking..." indicator (e.g., glowing dots or a spinning cosmic loader).

Step-by-Step Transparency: Before generating code, the agent MUST first output a clear, bulleted "Action Plan" in the chat, explicitly stating what it is going to do next (e.g., "1. Setting up project structure, 2. Building frontend components, 3. Connecting backend state").

Working State: Show a dynamic progress UI (like an animated terminal or file tree) that visualizes exactly which files Cosmic AI is currently creating or modifying (e.g., Creating components/Header.tsx...).

The agent should have a friendly, highly competent developer persona.

Settings Page:

A dedicated route accessible from the Home Page profile icon.

Include a sidebar layout for tabs like "Account", "Billing", "API Keys" (where users could input their own AI keys), and "Appearance".

Technical Constraints:

Use Next.js and Tailwind CSS for the frontend.

Use Framer Motion for all the smooth transitions, background animations, and "thinking/working" loading states.

Use Lucide React for modern, crisp icons. Make the home screen and login screen according to the image that is givenyou can add a conversation history sidebar to the Workspace so users can switch between past projects they've built in the showcase section only show the real work the the people do in the ai in add a credit system daily:5 Start up:10 when user give the prompt so the ai can analyse the prompt and see the length and the work and cut the credit from the user account and also in the prompt bar add a + section to add a image/file and also when user give the prompt to the AI agent so he automatically analysis the prompt again and ask the some questions to the user to get more butiful output you also add a auto answer button so the options that is asked by ai is auto fill by and also tick up and send by manually also and when user give the prompt so the ai is change the effect/animated by their work like 'thinking..' 'working' and tell the user what he is doing like replit.com agent I want fully I want my agent to integrated website also..........The last thing the home page is so bluey and too bad not like emergent.sh so make the home page again pure clar and butiful also also add a fully working publish system with first user preferences name then our host like 'cosmic .host' when the agent make something so in the preview in the right down sight add a bar where written 'made with cosmic' it's only remove when user use pro plane if owner of whesite click on it so it's showing it's an trend make and its removable if you use pro plane if other click onit so it's redrict to the our cosmic website

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://warpai.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/efcd0ef4-0b3d-49c5-9d9f-4d10bff3be8b).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

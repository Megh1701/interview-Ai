# 🎙️ Interview AI: Real-Time Voice Technical Interviewer

Interview AI is a state-of-the-art, automated technical voice interviewing platform. It allows candidates to undergo live, low-latency AI-led voice interviews customized in real-time according to their PDF resume details and public GitHub repositories.

The platform connects candidates directly to a voice model using **WebRTC**, monitors their posture and alignment during the interview using client-side **Google MediaPipe Face Tracking**, records the session, and generates a rich diagnostic feedback dashboard (scoring, strengths, weaknesses, and improvement plans) using **local or remote LLMs (Ollama/Qwen)**.

---

## 🏗️ System Architecture & Data Flow

This monorepo utilizes a decoupled architecture where React coordinates local MediaPipe checking and WebRTC streams, while the Express service orchestrates database persistence, OpenAI signaling, and local LLM evaluation.

```mermaid
graph TB
    subgraph Client [Browser - React Frontend]
        UI[React UI Components]
        MF[MediaPipe Face Tracker]
        RTC[WebRTC RTCPeerConnection]
        REC[Screen / Audio MediaRecorder]
    end

    subgraph API_Gateway [Express Backend Server]
        HTTP[Express Router]
        WS[WebSocket sideband Server]
        CTRL[Session & Result Controllers]
    end

    subgraph External_APIs [Third-Party Services]
        OAI[OpenAI Realtime API]
        GH[GitHub API]
        CLD[Cloudinary Storage]
    end

    subgraph Evaluation [LLM Analysis]
        OL[Ollama Local qwen3:8b]
    end

    subgraph Storage [Databases]
        DB[(PostgreSQL Database)]
        PRISMA[Prisma ORM]
    end

    %% Flow connections
    UI --> RTC
    UI --> MF
    UI --> REC

    RTC <-->|SDP Offer/Answer| HTTP
    HTTP <-->|WebRTC Voice Chat Proxy| OAI
    REC -->|Upload Recording| HTTP
    HTTP -->|Upload Audio/Video| CLD

    UI -->|Session Sockets| WS
    WS -->|Save Conversation Turn| PRISMA

    UI -->|Start Session| HTTP
    HTTP -->|Fetch Repos| GH
    HTTP -->|Parse Resume PDF| CTRL

    UI -->|Evaluate Interview| HTTP
    HTTP -->|Retrieve Transcripts| PRISMA
    HTTP -->|Run Prompt Analysis| OL

    PRISMA <--> DB
```

---

## ⏱️ Interactive Interview User Flow

The sequence of events below details how a session is prepared, carried out, live-monitored, recorded, and graded:

```mermaid
sequenceDiagram
    autonumber
    actor Candidate
    participant UI as React Frontend
    participant BE as Express Backend
    participant GH as GitHub API
    participant OAI as OpenAI Realtime API
    participant DB as PostgreSQL (Prisma)
    participant OL as Ollama Evaluator

    Candidate->>UI: Input GitHub URL & upload PDF Resume
    UI->>BE: POST /api/v1/start
    BE->>GH: Get GitHub repositories info
    BE->>BE: Parse Resume text (pdf-parse)
    BE->>DB: Save session info (Status: PROCESSING)
    BE-->>UI: Return session ID

    UI->>Candidate: Access interview page, grant mic/cam/screen share
    UI->>BE: POST /api/v1/Interviewsession/:id (SDP Offer)
    BE->>OAI: POST WebRTC connection (SDP Offer + Interview Instructions)
    OAI-->>BE: Return SDP Answer
    BE-->>UI: Return SDP Answer
    UI->>Candidate: Establish direct audio stream (Interview starts)

    loop Every frame of camera feed
        UI->>UI: MediaPipe Face Tracker check
        alt Candidate looks away (Left/Right/Up/Down/No Face)
            UI->>Candidate: Visual alert warning toast
        end
    end

    loop Audio conversation turns
        Candidate->>UI: Speak response
        UI->>BE: WebSocket (send transcript)
        BE->>DB: Save speech message (ConversationMessage model)
        OAI-->>UI: Speak back answer & transcript
        UI->>BE: WebSocket (send transcript)
        BE->>DB: Save speech message (ConversationMessage model)
    end

    Candidate->>UI: Conclude interview (clicks Stop)
    UI->>BE: POST /api/v1/Interviewsession/:id/stop (Status: COMPLETED)
    UI->>BE: POST /api/v1/Interviewsession/:id/upload (screen & audio recording blob)
    BE->>DB: Store video/audio link reference

    Candidate->>UI: Clicks View Results
    UI->>BE: POST /api/v1/Interviewsession/:id/analyze
    BE->>DB: Fetch messages transcript & resume/repos info
    BE->>OL: Query evaluation model (qwen3:8b JSON format)
    alt Ollama offline
        BE->>BE: Compute scoring via local rule-based fallback
    end
    BE->>DB: Upsert InterviewResult
    BE-->>UI: Return grades & actionable feedback
    UI->>Candidate: Render Score meters, Strengths, Weaknesses & Improvement Action Plan
```

---

## 🗄️ Database Schema & Entities (ERD)

The PostgreSQL database models managed by **Prisma** track candidate profile details, voice dialogue turns, and grade sheets:

```mermaid
erDiagram
    USER {
        string id PK
        string email UK
        string name
        datetime createdAt
    }
    INTERVIEW_SESSION {
        string id PK
        string githubUrl
        json parsedText
        string resumeText
        json InterviePlan
        enum Status
        string videoUrl
        string userId FK
        datetime createdAt
    }
    CONVERSATION_MESSAGE {
        string id PK
        string role
        string text
        string sessionId FK
        datetime createdAt
    }
    INTERVIEW_RESULT {
        string id PK
        int overallScore
        int technicalScore
        int communicationScore
        json strengths
        json weaknesses
        string feedback
        json improvementPlan
        string sessionId FK "Unique"
        datetime createdAt
    }

    USER ||--o{ INTERVIEW_SESSION : "has"
    INTERVIEW_SESSION ||--o{ CONVERSATION_MESSAGE : "contains"
    INTERVIEW_SESSION ||--|| INTERVIEW_RESULT : "evaluates to"
```

---

## 🌟 Key Functional Specs

### 1. 🎙️ High-Fidelity Voice Interface (WebRTC)

Rather than introducing text-to-speech lag, the application relies on an interactive browser-to-server **WebRTC SDP (Session Description Protocol)** negotiation pipeline. It forwards raw candidate microphone streams directly to OpenAI's audio servers (`gpt-realtime-mini`) and streams back natural vocal responses (configured with the custom `marin` voice profile).

### 👁️ Real-Time Face Alignment Tracking (MediaPipe)

Utilizing client-side WebGL calculations through Google's **MediaPipe `FaceLandmarker`**, the browser tracks facial orientations frame-by-frame. If a candidate shifts their eyes or turns their head away from the laptop screen (`LOOKING RIGHT`, `LOOKING LEFT`, `LOOKING UP`, `LOOKING DOWN`, or `FACE NOT DETECTED`), a state-based trigger fires warning feedback toasts via `Sonner`.

### 📁 Dyno Interview Architect (PDF & Github APIs)

- **PDF Extraction**: The backend parses uploaded PDF files locally using `pdf-parse`, compiling candidate experience descriptions.
- **GitHub Scraper**: Fetches names, language parameters, and project descriptions from the candidate's public repository list via the GitHub API.
- **Dynamic Context Builder**: The backend synthesizes this combined information to build targeted instructions, prompting the Realtime Voice model to ask questions directly testing the candidate's actual projects.

### 📊 AI Grading Core (Ollama)

Once completed, the full transcript log is compiled and analyzed. The backend runs a structured evaluation prompt against **Ollama (`qwen3:8b`)**, returning structured JSON scoring matrices. If Ollama is offline or experiences connection timeouts, the system falls back to a deterministic rule-based evaluation.

---

## 📁 Repository File Layout

```text
├── apps/
│   ├── backend/         # Express + Bun + WebSockets + Prisma Server
│   │   ├── prisma/      # Database models configuration (schema.prisma)
│   │   ├── src/
│   │   │   ├── config/      # DB Connection adapters, Cloudinary, and Limiter rules
│   │   │   ├── controllers/ # Session creation, stop operations, and Ollama/JSON grading
│   │   │   ├── routes/      # API Endpoint registrations
│   │   │   └── socket/      # Sideband WebSocket server mapping transcript items
│   │   ├── index.ts     # Bun backend entry point (Port 3006)
│   │   └── package.json # Backend dependencies list
│   │
│   └── frontend/        # React 19 Client
│       ├── src/
│       │   ├── components/  # Form (setup), Interview (call window), and Results pages
│       │   ├── hooks/       # useFaceTracking (MediaPipe) & useInterviewSession (WebRTC)
│       │   ├── lib/         # API Endpoint configs
│       │   ├── App.tsx      # Routing layout rules
│       │   └── index.ts     # Bun frontend build server (Port 3005)
│       └── package.json     # Frontend dependencies and TailwindCSS plugins
│
├── packages/            # Shareable Monorepo Modules
│   ├── eslint-config/   # Shared ESLint lint rules
│   ├── typescript-config/# Shared type definitions configuration
│   └── ui/              # Shareable React components stub
├── package.json         # Workspace manifests
└── turbo.json           # Turborepo task orchestrations
```

---

## 🚀 Step-by-Step Setup

### 📋 Requirements

- **Bun** runtime (version `>= 1.3.0`)
- **PostgreSQL** instance
- **OpenAI API Key** (with access to Realtime endpoints)
- **Ollama** installed locally (to run `qwen3:8b` model)

### 1. Environment Configurations

Add a `.env` file to your `apps/backend/` workspace:

```env
PORT=3006
FRONTEND_URL="http://localhost:3005"

# DB Connection URI
DATABASE_URL="postgresql://<user>:<password>@localhost:5432/ai_interviewer"

# OpenAI Realtime Voice Key
OPENAI_API_KEY="sk-proj-..."

# Cloudinary Details (optional)
CLOUDINARY_CLOUD_NAME="your_cloud_name"
CLOUDINARY_API_KEY="your_api_key"
CLOUDINARY_API_SECRET="your_api_secret"

# Ollama details
OLLAMA_URL="http://localhost:11434"
OLLAMA_MODEL="qwen3:8b"
```

### 2. Install Project Dependencies

Run this in the root of the workspace directory:

```bash
bun install
```

### 3. PostgreSQL Database Setup (Prisma)

Generate the typing client and push tables directly into your database instance:

```bash
cd apps/backend
bun run prisma db push
bun run prisma generate
cd ../..
```

### 4. Fetch the Local Ollama Model

Make sure Ollama is active on your device and pull the grading model:

```bash
ollama pull qwen3:8b
```

### 5. Start Development Servers

Start both backend (Express) and frontend (React) services concurrently:

```bash
bun dev
```

The React workspace will bind on `http://localhost:3005`, and the Express API will listen on `http://localhost:3006`.

---

## 🔌 API Route Matrix

All HTTP routes map to the backend endpoint prefix: `http://localhost:3006/api/v1`

| Method | Endpoint                         | Data Parameters                                      | Description                                                                   |
| :----- | :------------------------------- | :--------------------------------------------------- | :---------------------------------------------------------------------------- |
| `POST` | `/start`                         | `Multipart Form` (file: `resume`, text: `githubUrl`) | Extracts text from resume, checks GitHub repositories, and starts a session.  |
| `POST` | `/Interviewsession/:id`          | `text/plain` (SDP Offer String)                      | Negotaties SDP offer and hooks WebRTC connection directly to OpenAI Realtime. |
| `POST` | `/Interviewsession/:id/stop`     | `{ messages: Array<{ role, text }> }`                | Stops the session and stores generated conversation log turns.                |
| `GET`  | `/Interviewsession/:id/messages` | None                                                 | Fetches conversation histories for debugging.                                 |
| `POST` | `/Interviewsession/:id/upload`   | `Multipart Form` (file: `recording` blob)            | Accepts and stores recorded candidate session streams (Cloudinary/local).     |
| `POST` | `/Interviewsession/:id/analyze`  | None                                                 | Runs AI parsing evaluations via Ollama to generate final score dashboards.    |
| `GET`  | `/Interviewsession/:id/result`   | Query param: `?role=admin/user`                      | Fetches performance grades (scores, strengths, weaknesses, plans).            |

---

## 🛠️ Workspaces CLI Commands

The following commands can be executed from the root of the monorepo:

- **Run Dev Servers**: `bun dev` (runs `turbo run dev`)
- **Build Services**: `bun run build` (runs webpack/esbuild building for workspaces)
- **Check TypeScript compiling**: `bun run check-types`
- **Lint Code**: `bun run lint`
- **Format Code**: `bun run format` (runs Prettier autoformatting on `.ts`, `.tsx`, and `.md` files)

---

## 🛟 Troubleshooting & Reference

#### ⚠️ Database Connection Issues

- Ensure your local PostgreSQL service is running.
- Ensure credentials in `DATABASE_URL` matches your local database user, password, and port settings.
- If you change schemas, re-run `bun run prisma db push` and `bun run prisma generate` inside the backend directory to refresh database clients.

#### ⚠️ WebRTC Connection Fails (Call hangs or drops)

- Confirm your `OPENAI_API_KEY` is active and correct.
- Verify your internet network permits WebRTC connection handshakes (firewalls or restricted company networks might block SDP packets).
- Look at the console logs of `apps/backend/` to inspect status returns from OpenAI's Realtime signaling endpoint.

#### ⚠️ Ollama Offline Fallback

- If the AI feedback dashboard shows a message warning about offline evaluations, start Ollama locally (`ollama serve`) and ensure you pulled the model (`ollama pull qwen3:8b`).
- Check that the model specified in the `OLLAMA_MODEL` env matches the pulled local tag.
- The server will run fallback metrics so developers can still view mock feedback without running LLM services locally.

#### ⚠️ Face Tracker Fails to Load

- Ensure your browser permits access to webcam streams.
- Ensure the MediaPipe models load correctly from CDN servers. In case of network limits, look at browser developer logs for dynamic asset errors.

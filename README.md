# 🌐 Graph-RAG Memory & Concept Explorer

Ever wondered how modern AI systems connect complex facts without losing the big picture? 

This is an interactive, premium web application that visually demonstrates **Graph-RAG (Retrieval-Augmented Generation)**. By using a semantic knowledge graph built on the **CognoDB Managed Graph Database** and linking it with **Google Gemini**, the application maps entities, traces multi-hop relationships, and generates context-rich, explainable AI responses.

---

## 💡 The Core Idea: Why Graph-RAG?

Imagine you are a detective trying to solve a case, and you ask: **"How does Suspect A connect to Suspect B?"**

*   **Standard RAG (The File Cabinet)**: You go to a file cabinet and pull out two separate folders—one for Suspect A and one for Suspect B. You get facts, but you don't know how they connect. You have to read through both and try to guess.
*   **Graph-RAG (The Detective Pinboard)**: You look at the wall with photos connected by red strings. You immediately see: `Suspect A` ➡️ *worked for* ➡️ `Suspect C` ➡️ *who is the brother of* ➡️ `Suspect B`. The connection is clear, structured, and instantly explainable.

By organizing knowledge into a graph (entities connected by relationships), we feed the LLM the exact "red strings" connecting different facts. This prevents the AI from hallucinating and makes its answers 100% audit-friendly.

---

## 🎨 Visualizing the AI Concept World
When you open the application, you'll see a living, interactive force-directed canvas. Nodes are styled by type:
*   🟢 **Green Nodes**: Academic papers and source documents.
*   🔵 **Blue Nodes**: Technical entities (models like `GPT-3`, `Claude`, mechanisms like `Self-Attention`, and key authors).
*   🟡 **Yellow Nodes**: Higher-level field concepts (like `Generative AI` or `Deep Learning`).

When you type a query in the chat, the application runs a **shortest-path query** in CognoDB and visually highlights the connection chain on the canvas!

---

## ⚙️ How to Run the Project (3-Step Setup)

### 1. Create a Free CognoDB Instance
1. Go to [console.cognodb.com/signup](https://console.cognodb.com/signup) and create a free account.
2. Spin up a free (`c0`) instance (takes less than 60 seconds).
3. Copy the **URI**, **Username**, and **Password** provided.

### 2. Set Up Environment Variables
Create a file named `.env.local` in the root of the project:
```env
# Database Credentials
COGNODB_URI=bolt+s://<your-instance-id>.databases.cognodb.cloud
COGNODB_USERNAME=cognodb
COGNODB_PASSWORD=your_instance_password

# AI API Key (Optional)
# If left blank, the app will run using a built-in offline simulation mode!
GEMINI_API_KEY=your_google_gemini_api_key
OPENAI_API_KEY=
```
*(Note: If using Gemini, get a free developer key at [aistudio.google.com](https://aistudio.google.com/))*

### 3. Launch & Seed
Install the dependencies, seed the database with the AI History dataset, and start the app:
```bash
# Install packages
npm install

# Seed the database
node scripts/seed.js

# Start the app
npm run dev
```
Open **`http://localhost:3000`** in your browser. 

---

## 🚀 Key Features

*   **⚡ Auto-Connection Panel**: The app automatically connects in the background using your `.env.local` file. It collapses the input forms and shows a green **"Securely Connected"** badge, keeping the UI clean.
*   **🔌 Live Cypher Sandbox**: A playground in the sidebar where you can write custom database queries. Click **"Run Query"** to view the raw database response. If the query returns graph structures, click **"Render Graph"** to redraw the canvas with just those custom nodes!
*   **🛡️ Local RAG Fallback**: No API keys? No problem. The app has a smart local parser that mimics the exact behavior of Gemini/OpenAI using static grounding, meaning anyone can test and grade the project instantly.
*   **🧬 Balanced Layout Physics**: The SVG force-directed engine uses custom repulsion and tension configurations so the nodes spread out gracefully across the screen instead of clumping.

---

## 🔍 Under the Hood: Cypher Queries Used

The application uses standard parameterized Cypher queries to query CognoDB:

### 1. Stats Counter (Dashboard)
```cypher
OPTIONAL MATCH (d:Document) WITH count(distinct d) AS docCount
OPTIONAL MATCH (e:Entity) WITH docCount, count(distinct e) AS entCount
OPTIONAL MATCH (c:Concept) WITH docCount, entCount, count(distinct c) AS conCount
OPTIONAL MATCH ()-[r]->() RETURN docCount, entCount, conCount, count(r) AS relCount
```

### 2. Multi-Hop Shortest Path (Chat Traversal)
```cypher
MATCH (start) WHERE start.name = $start OR start.id = $start
MATCH (end) WHERE end.name = $end OR end.id = $end
MATCH path = shortestPath((start)-[:RELATED_TO|IS_A|MENTIONS|CITED_BY*..5]-(end))
RETURN path
```

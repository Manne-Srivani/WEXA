const { loadEnvConfig } = require('@next/env');
const neo4j = require('neo4j-driver');

// Load environment variables for local CLI executions
loadEnvConfig(process.cwd());

const seedData = {
  documents: [
    {
      id: "doc_attention",
      title: "Attention Is All You Need",
      content: "We propose a new simple network architecture, the Transformer, based solely on self-attention mechanisms, dispensing with recurrence and convolutions entirely. This model achieves state-of-the-art results on translation tasks and is highly parallelizable.",
      author: "Vaswani et al. (Google)",
      url: "https://arxiv.org/abs/1706.03762"
    },
    {
      id: "doc_gpt3",
      title: "Language Models are Few-Shot Learners",
      content: "We train GPT-3, an autoregressive language model with 175 billion parameters, and evaluate its performance on translation, question-answering, and cloze tasks. We show that scaling language models greatly improves task-agnostic, few-shot performance, proving that massive pre-training acts as an implicit multitask learner.",
      author: "Brown et al. (OpenAI)",
      url: "https://arxiv.org/abs/2005.14165"
    },
    {
      id: "doc_bert",
      title: "BERT: Pre-training of Deep Bidirectional Transformers",
      content: "BERT is designed to pre-train deep bidirectional representations from unlabeled text by jointly conditioning on both left and right context in all layers. As a result, the pre-trained BERT model can be fine-tuned with just one additional output layer to create state-of-the-art models for a wide range of tasks.",
      author: "Devlin et al. (Google)",
      url: "https://arxiv.org/abs/1810.04805"
    },
    {
      id: "doc_claude",
      title: "Constitutional AI: Harmlessness from AI Feedback",
      content: "We describe our training of Claude, a harmless and helpful assistant, using a method called Constitutional AI. The model is trained to critique and revise its own responses using a set of principles (a 'constitution') rather than human feedback, illustrating a scalable alignment technique.",
      author: "Askell et al. (Anthropic)",
      url: "https://arxiv.org/abs/2212.08073"
    },
    {
      id: "doc_llama",
      title: "LLaMA: Open and Efficient Foundation Language Models",
      content: "We introduce LLaMA, a collection of foundation language models ranging from 7B to 65B parameters. LLaMA-13B outperforms GPT-3 on most benchmarks while being 10x smaller, allowing it to be run on a single consumer GPU, sparking an open-source AI revolution.",
      author: "Touvron et al. (Meta)",
      url: "https://arxiv.org/abs/2302.13971"
    },
    {
      id: "doc_rag",
      title: "Retrieval-Augmented Generation for Knowledge-Intensive Tasks",
      content: "We propose Retrieval-Augmented Generation (RAG), an architecture that combines pre-trained parametric memory (a sequence-to-sequence generator) with non-parametric memory (a vector database search retriever). We show that RAG improves factual accuracy on open-domain QA.",
      author: "Lewis et al. (Meta)",
      url: "https://arxiv.org/abs/2005.11401"
    }
  ],
  entities: [
    {
      name: "Transformer",
      type: "Architecture",
      description: "A neural network architecture based entirely on self-attention mechanisms, replacing recurrent networks like LSTMs."
    },
    {
      name: "Self-Attention",
      type: "Mechanism",
      description: "An attention mechanism relating different positions of a single sequence to compute a representation of the sequence."
    },
    {
      name: "GPT-3",
      type: "Model",
      description: "A large autoregressive transformer-based language model developed by OpenAI that pioneered few-shot prompting."
    },
    {
      name: "BERT",
      type: "Model",
      description: "A bidirectional transformer-based representation model developed by Google for semantic language understanding."
    },
    {
      name: "Claude",
      type: "Model",
      description: "A suite of multimodal conversational models developed by Anthropic, focused on safety and alignment."
    },
    {
      name: "LLaMA",
      type: "Model",
      description: "An open foundation language model released by Meta AI that democratized fine-tuning and local inference."
    },
    {
      name: "RAG",
      type: "Architecture",
      description: "Retrieval-Augmented Generation, combining pre-trained generators with external document retrieval systems."
    },
    {
      name: "Constitutional AI",
      type: "Method",
      description: "A method to train AI systems to be helpful and harmless using a set of rules and self-correction cycles."
    },
    {
      name: "Vaswani",
      type: "Person",
      description: "Ashish Vaswani, lead author of the seminal paper 'Attention Is All You Need' which introduced the Transformer."
    },
    {
      name: "Vector Search",
      type: "Technology",
      description: "The technique of finding semantically similar content by comparing embeddings in high-dimensional vector spaces."
    },
    {
      name: "Knowledge Graph",
      type: "Technology",
      description: "A network of real-world entities, concepts, and events, linked by semantic relationships."
    },
    {
      name: "Graph-RAG",
      type: "Architecture",
      description: "An advanced RAG architecture that queries Knowledge Graphs to extract structured multi-hop context for LLMs."
    }
  ],
  concepts: [
    {
      name: "Deep Learning",
      definition: "A branch of machine learning utilizing multi-layered artificial neural networks to learn representations from data."
    },
    {
      name: "Natural Language Processing",
      definition: "An interdisciplinary field of computer science and linguistics focused on enabling computers to process human language."
    },
    {
      name: "Generative AI",
      definition: "A class of AI systems capable of generating new content (text, code, images) that resembles human creations."
    },
    {
      name: "Alignment",
      definition: "The field of research aimed at ensuring that AI systems act in accordance with human values and intentions."
    }
  ],
  mentions: [
    { docId: "doc_attention", entName: "Transformer" },
    { docId: "doc_attention", entName: "Self-Attention" },
    { docId: "doc_attention", entName: "Vaswani" },
    { docId: "doc_gpt3", entName: "GPT-3" },
    { docId: "doc_gpt3", entName: "Transformer" },
    { docId: "doc_bert", entName: "BERT" },
    { docId: "doc_bert", entName: "Transformer" },
    { docId: "doc_claude", entName: "Claude" },
    { docId: "doc_claude", entName: "Constitutional AI" },
    { docId: "doc_llama", entName: "LLaMA" },
    { docId: "doc_llama", entName: "Transformer" },
    { docId: "doc_rag", entName: "RAG" },
    { docId: "doc_rag", entName: "Vector Search" }
  ],
  related: [
    { fromName: "GPT-3", toName: "Transformer", weight: 0.8, context: "Built using a decoder-only Transformer architecture." },
    { fromName: "BERT", toName: "Transformer", weight: 0.8, context: "Built using a bidirectional encoder-only Transformer architecture." },
    { fromName: "LLaMA", toName: "Transformer", weight: 0.8, context: "An open weights optimization of the original Transformer layout." },
    { fromName: "Claude", toName: "Transformer", weight: 0.8, context: "Relies on the Transformer architecture for contextual understanding." },
    { fromName: "Transformer", toName: "Self-Attention", weight: 0.95, context: "The Transformer relies entirely on self-attention to link token positions." },
    { fromName: "Claude", toName: "Constitutional AI", weight: 0.9, context: "Developed and aligned by Anthropic using Constitutional AI." },
    { fromName: "RAG", toName: "Vector Search", weight: 0.7, context: "Uses vector similarity search to fetch relevant document contexts." },
    { fromName: "Graph-RAG", toName: "RAG", weight: 0.9, context: "Extends RAG by replacing/augmenting flat vector lists with graph queries." },
    { fromName: "Graph-RAG", toName: "Knowledge Graph", weight: 0.85, context: "Queries structured Knowledge Graphs to discover multi-hop links." }
  ],
  isa: [
    { entName: "Transformer", conName: "Deep Learning" },
    { entName: "GPT-3", conName: "Generative AI" },
    { entName: "Claude", conName: "Generative AI" },
    { entName: "LLaMA", conName: "Generative AI" },
    { entName: "BERT", conName: "Natural Language Processing" },
    { entName: "Constitutional AI", conName: "Alignment" },
    { entName: "RAG", conName: "Natural Language Processing" },
    { entName: "Graph-RAG", conName: "Natural Language Processing" }
  ],
  citations: [
    { docId: "doc_gpt3", citedDocId: "doc_attention" },
    { docId: "doc_bert", citedDocId: "doc_attention" },
    { docId: "doc_llama", citedDocId: "doc_attention" },
    { docId: "doc_rag", citedDocId: "doc_attention" }
  ]
};

/**
 * Main seeding function that connects to CognoDB and builds the graph structure.
 */
async function seedDatabase(customUri, customPassword) {
  const uri = customUri || process.env.COGNODB_URI;
  const password = customPassword || process.env.COGNODB_PASSWORD;
  const username = process.env.COGNODB_USERNAME || 'cognodb';

  if (!uri || !password) {
    throw new Error('Database credentials missing. Set COGNODB_URI and COGNODB_PASSWORD in .env.local or provide them.');
  }

  const driver = neo4j.driver(uri, neo4j.auth.basic(username, password));
  const session = driver.session();

  try {
    console.log('Connecting to CognoDB at:', uri);
    
    // 1. Clear existing database
    console.log('Clearing existing data from graph...');
    await session.run('MATCH (n) DETACH DELETE n');

    // 2. Create Documents
    console.log('Creating Document nodes...');
    for (const doc of seedData.documents) {
      await session.run(
        `MERGE (d:Document {id: $id})
         SET d.title = $title, d.content = $content, d.author = $author, d.url = $url`,
        doc
      );
    }

    // 3. Create Entities
    console.log('Creating Entity nodes...');
    for (const ent of seedData.entities) {
      await session.run(
        `MERGE (e:Entity {name: $name})
         SET e.type = $type, e.description = $description`,
        ent
      );
    }

    // 4. Create Concepts
    console.log('Creating Concept nodes...');
    for (const con of seedData.concepts) {
      await session.run(
        `MERGE (c:Concept {name: $name})
         SET c.definition = $definition`,
        con
      );
    }

    // 5. Create Document MENTIONS Entity
    console.log('Creating MENTIONS relationships...');
    for (const r of seedData.mentions) {
      await session.run(
        `MATCH (d:Document {id: $docId})
         MATCH (e:Entity {name: $entName})
         MERGE (d)-[:MENTIONS]->(e)`,
        r
      );
    }

    // 6. Create Entity RELATED_TO Entity
    console.log('Creating RELATED_TO relationships...');
    for (const r of seedData.related) {
      await session.run(
        `MATCH (e1:Entity {name: $fromName})
         MATCH (e2:Entity {name: $toName})
         MERGE (e1)-[rel:RELATED_TO]->(e2)
         SET rel.weight = $weight, rel.context = $context`,
        r
      );
    }

    // 7. Create Entity IS_A Concept
    console.log('Creating IS_A relationships...');
    for (const r of seedData.isa) {
      await session.run(
        `MATCH (e:Entity {name: $entName})
         MATCH (c:Concept {name: $conName})
         MERGE (e)-[:IS_A]->(c)`,
        r
      );
    }

    // 8. Create Document CITED_BY Document
    console.log('Creating CITED_BY relationships...');
    for (const r of seedData.citations) {
      await session.run(
        `MATCH (d1:Document {id: $docId})
         MATCH (d2:Document {id: $citedDocId})
         MERGE (d1)-[:CITED_BY]->(d2)`,
        r
      );
    }

    console.log('Seeding finished successfully.');
    return { success: true, counts: {
      documents: seedData.documents.length,
      entities: seedData.entities.length,
      concepts: seedData.concepts.length,
      relationships: seedData.mentions.length + seedData.related.length + seedData.isa.length + seedData.citations.length
    }};
  } catch (error) {
    console.error('Database seeding error:', error);
    throw error;
  } finally {
    await session.close();
    await driver.close();
  }
}

// Execute if run directly from Command Line
if (require.main === module) {
  seedDatabase()
    .then((res) => {
      console.log('Seeding completed successfully:', res.counts);
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seeding failed:', err.message);
      process.exit(1);
    });
}

module.exports = { seedDatabase, seedData };

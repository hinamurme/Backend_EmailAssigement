
const {
  storeEmail,
  searchEmails,
  getCollection,
} = require("./services/vectorStoreService");

async function test() {
  try {
    // Store sample email
    const result = await storeEmail({
      id: "service-test-001",
      threadId: "thread-001",
      from: "hr@company.com",
      subject: "MERN Stack Developer Interview",
      date: new Date().toISOString(),
      snippet: "Your interview is scheduled for tomorrow.",
      body: "Hello, your MERN Stack Developer interview is scheduled for tomorrow at 11 AM.",
    });

    console.log("Store Result:", result);

    // Search email
    const emails = await searchEmails(
      "When is my MERN developer interview?"
    );

    console.log("Search Results:", emails);

    const collection = await getCollection();
    console.log("Total Emails:", await collection.count());

  } catch (error) {
    console.error("Test Failed:", error);
  }
}

test();

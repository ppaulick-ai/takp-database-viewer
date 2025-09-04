// Firebase Admin SDK for interacting with Firebase services
const admin = require("firebase-admin");
// Firebase Functions SDK for creating Cloud Functions
const functions = require("firebase-functions");
// Axios is a modern, promise-based HTTP client for making requests
const axios = require("axios");

// Initialize the Firebase Admin SDK to access other Firebase services
admin.initializeApp();

// An array of objects defining the files to be copied.
// Each object contains the source URL and the destination filename in your bucket.
const filesToCopy = [
  {
    url: "https://www.takproject.net/magelo/export/TAKP_character.txt",
    destination: "TAKP_character.txt",
  },
  {
    url: "https://www.takproject.net/magelo/export/TAKP_character_inventory.txt",
    destination: "TAKP_character_inventory.txt",
  },
  {
    url: "https://www.takproject.net/magelo/export-TAKPTLP/TAKPTLP_character.txt",
    destination: "TAKPTLP_character.txt",
  },
  {
    url: "https://www.takproject.net/magelo/export-TAKPTLP/TAKPTLP_character_inventory.txt",
    destination: "TAKPTLP_character_inventory.txt",
  },
];

/**
 * A scheduled Cloud Function that runs daily to fetch text files from external URLs
 * and store them in your default Firebase Storage bucket.
 */
exports.fetchAndStoreTxtFiles = functions.pubsub
  // Define the schedule using a cron-style string.
  // This means "at 0 minutes past the 8th hour, every day".
  .schedule("0 8 * * *")
  // Set the timezone to ensure the job runs at the correct local time.
  .timeZone("America/Chicago") // US Central Time
  .onRun(async (context) => {
    console.log("Scheduled file copy job has started.");

    // Get a reference to your project's default Firebase Storage bucket.
    const bucket = admin.storage().bucket();

    // Create an array of promises, one for each file copy operation.
    // This allows all file downloads to run in parallel.
    const copyPromises = filesToCopy.map(async (fileInfo) => {
      try {
        console.log(`Fetching: ${fileInfo.url}`);

        // Fetch the file from the source URL. We set responseType to 'stream'
        // to handle the data efficiently without loading it all into memory.
        const response = await axios({
          method: "get",
          url: fileInfo.url,
          responseType: "stream",
        });

        // Get a reference to the destination file object in your Storage bucket.
        const file = bucket.file(fileInfo.destination);

        // Create a write stream to the destination file.
        const writeStream = file.createWriteStream();

        // Pipe the downloaded data stream directly into the Storage write stream.
        response.data.pipe(writeStream);

        // Return a new promise that resolves when the write stream is finished
        // or rejects if an error occurs.
        return new Promise((resolve, reject) => {
          writeStream.on("finish", () => {
            console.log(`Successfully copied '${fileInfo.destination}'.`);
            resolve();
          });
          writeStream.on("error", (error) => {
            console.error(`Error copying '${fileInfo.destination}':`, error);
            reject(error);
          });
        });
      } catch (error) {
        console.error(`Failed to fetch '${fileInfo.url}':`, error.message);
        // Return a resolved promise here so that the failure of one file
        // doesn't prevent other files from being processed by Promise.all.
        return Promise.resolve();
      }
    });

    // Wait for all the file copy operations to complete.
    await Promise.all(copyPromises);

    console.log("Scheduled file copy job has finished.");
    // Return null to indicate a successful run.
    return null;
  });

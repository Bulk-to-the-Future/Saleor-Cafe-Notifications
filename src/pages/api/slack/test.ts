import type { NextApiRequest, NextApiResponse } from "next";
import axios from "axios";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === "POST") {
    try {
      const testMessage = `🚀 *BulkMagic Notification Service Test*\n\n` +
        `This is a test message to verify Slack integration.\n` +
        `Timestamp: ${new Date().toISOString()}`;

      await axios.post(process.env.SLACK_WEBHOOK_URL!, {
        text: testMessage,
      });

      res.status(200).json({ status: "success" });
    } catch (error) {
      res.status(500).json({ status: "error", message: (error as Error).message });
    }
  } else {
    res.status(405).end();
  }
}
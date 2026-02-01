const express = require("express");
const router = express.Router();
const chatController = require("../controller/chatController");
const personalChatController = require("../controller/personalChatController");
const geminiController = require("../controller/geminiController");
const mediaController = require("../controller/mediaController");
const archiveController = require("../controller/archiveController");
const seenController = require("../controller/seenController");
const userAuthentication = require("../middleware/auth");

router.post("/sendMessage", userAuthentication, chatController.sendMessage);
router.post("/sendPersonalMessage", userAuthentication, personalChatController.sendPersonalMessage);
router.get("/getPersonalMessages/:recipientId", userAuthentication, personalChatController.getPersonalMessages);
router.post("/uploadGroupMedia", userAuthentication, ...(Array.isArray(mediaController.uploadGroupMedia) ? mediaController.uploadGroupMedia : [mediaController.uploadGroupMedia]));
router.post("/uploadPersonalMedia", userAuthentication, ...(Array.isArray(mediaController.uploadPersonalMedia) ? mediaController.uploadPersonalMedia : [mediaController.uploadPersonalMedia]));
router.post("/markAsSeen", userAuthentication, seenController.markAsSeen);
router.post("/getPredictiveSuggestions", userAuthentication, geminiController.getPredictiveSuggestions);
router.post("/getSmartReplies", userAuthentication, geminiController.getSmartReplies);
router.get("/testGemini", userAuthentication, geminiController.testGeminiConnection);
router.post("/resetQuota", userAuthentication, geminiController.resetQuota);
// Archive routes (admin only - you may want to add admin authentication)
router.post("/archiveMessages", userAuthentication, async (req, res) => {
  try {
    const { daysOld } = req.body;
    const result = await archiveController.archiveOldMessages(daysOld || 1);
    
    if (result.error) {
      return res.status(500).json({
        success: false,
        message: "Archive process failed",
        error: result.error
      });
    }
    
    return res.status(200).json({
      success: true,
      message: "Messages archived successfully",
      archived: result.archived,
      deleted: result.deleted
    });
  } catch (error) {
    console.error("Error in archive route:", error);
    return res.status(500).json({
      success: false,
      message: "Error archiving messages",
      error: error.message
    });
  }
});
// router.get("/getMessages", chatController.getMessages);

module.exports = router;
import { Config } from "@remotion/cli/config";

// High-quality H.264 MP4 that plays everywhere (YouTube, Instagram, LinkedIn, WhatsApp).
Config.setVideoImageFormat("jpeg");
Config.setJpegQuality(95);
Config.setCodec("h264");
Config.setCrf(16);
Config.setPixelFormat("yuv420p");
Config.setOverwriteOutput(true);

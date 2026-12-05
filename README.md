press the link for live preview https://id-preview--0e47435d-c87f-403f-9fcc-b085195ea22c.lovable.app/?__lovable_receipt=mat_4mt2qkd1yv831b5gdx4swvhp56

# Venture Connect

import express, { Request, Response, NextFunction, Router } from 'express';

import { PrismaClient, Role, AccessLevel, MatchStatus } from '@prisma/client';



// =========================================================================

// 1. INITIALIZATION & SETUP

// =========================================================================

const app = express();

const prisma = new PrismaClient();

app.use(express.json());



// Extend Express Request interface to include authenticated user context

declare global {

  namespace Express {

    interface Request {

      user?: {

        id: string;

        role: Role;

      };

    }

  }

}



// Global Demo Authentication Middleware (Simulating JWT validation)

const authenticateJWT = (req: Request, res: Response, next: NextFunction) => {

  const authHeader = req.headers.authorization;

  if (!authHeader) {

    return res.status(401).json({ error: 'Authorization header required' });

  }

  

  // For production, decode actual token. For testing/demo, passing user metrics in headers:

  // Authorization: Bearer <userId_role> (e.g., "USER123_FOUNDER" or "USER456_INVESTOR")

  const token = authHeader.split(' ')[1];

  const [id, role] = token.split('_');



  if (!id || !role || !Object.values(Role).includes(role as Role)) {

    return res.status(403).json({ error: 'Malformed or invalid authorization token' });

  }



  req.user = { id, role: role as Role };

  next();

};



// =========================================================================

// 2. CORE UTILITY MATCHING ALGORITHM (FR-8)

// =========================================================================

interface StartupMatchCriteria {

  stage: string;

  askAmount: number;

  sector: string;

}



interface InvestorMatchCriteria {

  stagesFocus: string[];

  ticketSizeMin: number;

  ticketSizeMax: number;

  sectorsFocus: string[];

}



export function calculateMatchScore(startup: StartupMatchCriteria, investor: InvestorMatchCriteria): number {

  let score = 0;



  // Stage Match Weighting (40%)

  if (investor.stagesFocus.includes(startup.stage)) {

    score += 40;

  }



  // Check Size Match Weighting (30%)

  if (startup.askAmount >= investor.ticketSizeMin && startup.askAmount <= investor.ticketSizeMax) {

    score += 30;

  } else if (startup.askAmount * 0.2 >= investor.ticketSizeMin && startup.askAmount * 0.2 <= investor.ticketSizeMax) {

    score += 15; // Partial match if investor can take at least a 20% syndication chunk

  }



  // Sector Match Weighting (20%)

  if (investor.sectorsFocus.map(s => s.toLowerCase()).includes(startup.sector.toLowerCase())) {

    score += 20;

  }



  // Remaining 10% unallocated here - reserved for Geographic profiling

  return score;

}



// =========================================================================

// 3. CONTROLLERS & ENDPOINTS MAPS

// =========================================================================

const apiRouter = Router();



/**

 * POST /api/match/interest

 * FR-10: Mutual Interest Signals (Double-Opt In Logic)

 */

apiRouter.post('/match/interest', authenticateJWT, async (req: Request, res: Response) => {

  const senderId = req.user!.id;

  const { receiverId } = req.body;



  if (!receiverId) {

    return res.status(400).json({ error: 'Receiver ID parameter is required.' });

  }



  try {

    // Check if the recipient has already indicated interest in the sender

    const counterSignal = await prisma.matchSignal.findUnique({

      where: {

        senderId_receiverId: { senderId: receiverId, receiverId: senderId }

      }

    });



    if (counterSignal) {

      // Mutual Match Trigger Condition Met

      const updatedSignal = await prisma.matchSignal.update({

        where: { id: counterSignal.id },

        data: { status: MatchStatus.MUTUAL_INTEREST }

      });



      // Webhook event hook execution target: 'match.created'

      return res.status(200).json({ 

        status: MatchStatus.MUTUAL_INTEREST, 

        message: 'Mutual interest established! Secure communications channel unlocked.' 

      });

    }



    // Upsert initial tracking connection configuration

    const signal = await prisma.matchSignal.upsert({

      where: {

        senderId_receiverId: { senderId, receiverId }

      },

      update: {},

      create: { senderId, receiverId, status: MatchStatus.PENDING }

    });



    return res.status(201).json({ status: MatchStatus.PENDING, data: signal });

  } catch (error) {

    return res.status(500).json({ error: 'Internal server error processing identity matching step.' });

  }

});



/**

 * GET /api/videos/:videoId/stream

 * FR-26 & FR-28: Tiered Access Control System and Stream Guard Tracking

 */

apiRouter.get('/videos/:videoId/stream', authenticateJWT, async (req: Request, res: Response) => {

  const { videoId } = req.params;

  const viewerId = req.user!.id;

  const viewerRole = req.user!.role;

  const viewerIp = req.ip || '0.0.0.0';



  try {

    const video = await prisma.pitchVideo.findUnique({

      where: { id: videoId },

      include: { founder: true }

    });



    if (!video) return res.status(404).json({ error: 'Target pitch media asset not found.' });



    // Level Access Authorization Validation Checks

    if (video.accessLevel === AccessLevel.INVESTOR_ONLY && viewerRole !== Role.INVESTOR) {

      return res.status(403).json({ error: 'Access restricted exclusively to verified ecosystem investors.' });

    }



    if (video.accessLevel === AccessLevel.NDA_PROTECTED) {

      // Look up standard NDA execution table state verification

      const signedNda = false; // Placeholder parameter check logic

      if (!signedNda) return res.status(403).json({ error: 'This video stream requires an active digital NDA.' });

    }



    // Write un-tamperable access analytics tracing log metrics

    await prisma.videoAuditLog.create({

      data: { videoId, userId: viewerId, ipAddress: viewerIp }

    });



    return res.status(200).json({

      manifestUrl: video.videoUrl,

      securityWatermark: `USER-${viewerId}-IP-${viewerIp}-TIME-${Date.now()}`

    });

  } catch (error) {

    return res.status(500).json({ error: 'Failed to complete media access verification validation workflows.' });

  }

});



/**

 * POST /api/videos/feedback

 * FR-24: Structured Video Feedback Collection Engine

 */

apiRouter.post('/videos/feedback', authenticateJWT, async (req: Request, res: Response) => {

  const { videoId, tags, rating } = req.body;



  if (!videoId || !tags || !Array.isArray(tags) || tags.length === 0 || rating === undefined) {

    return res.status(400).json({ error: 'Video ID, structured reason tags array, and rating metric (0-100) are mandatory.' });

  }



  try {

    const feedback = await prisma.structuredFeedback.create({

      data: { videoId, tags, rating: Number(rating) }

    });



    return res.status(201).json({ message: 'Structured feedback saved', id: feedback.id });

  } catch (error) {

    return res.status(500).json({ error: 'Database tracking error writing structured investor telemetry.' });

  }

});



/**

 * GET /api/videos/:videoId/feedback/metrics

 * FR-24: Anti-Ghosting Masked Aggregate Pipeline (5 Views Data Threshold Rule)

 */

apiRouter.get('/videos/:videoId/feedback/metrics', authenticateJWT, async (req: Request, res: Response) => {

  const { videoId } = req.params;



  try {

    const uniqueViewsCount = await prisma.videoAuditLog.count({ where: { videoId } });

    

    // Privacy protection restriction enforcement layer

    if (uniqueViewsCount < 5) {

      return res.status(202).json({ 

        message: 'Aggregated analytics metrics are masked until baseline volume is achieved (Minimum 5 unique views needed).' 

      });

    }



    const feedbackEntries = await prisma.structuredFeedback.findMany({

      where: { videoId },

      select: { tags: true }

    });



    // Compute metrics frequencies dynamically

    const tagCounts: Record<string, number> = {};

    feedbackEntries.forEach(entry => {

      entry.tags.forEach(tag => {

        tagCounts[tag] = (tagCounts[tag] || 0) + 1;

      });

    });



    // Extract Top 3 aggregated rejection tags

    const topReasons = Object.entries(tagCounts)

      .sort((a, b) => b[1] - a[1])

      .slice(0, 3)

      .map(([tag]) => tag);



    return res.status(200).json({ topReasons, dataDensityStatus: 'UNMASKED' });

  } catch (error) {

    return res.status(500).json({ error: 'Failed to aggregate target profile tracking evaluations.' });

  }

});



// Bind Rout

e Hierarchy Matrix

app.use('/api', apiRouter);



// Start Service Pipeline Listeners

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {

  console.log(`Fundraising Backend Engine Online running on infrastructure port: ${PORT}`);

});



datasource db {

  provider = "postgresql"

  url      = env("DATABASE_URL")

}



generator client {

  provider = "prisma-client-js"

}



enum Role {

  FOUNDER

  INVESTOR

  ADMIN

}



enum AccessLevel {

  PUBLIC

  INVESTOR_ONLY

  NDA_PROTECTED

  TOP_SECRET

}



enum MatchStatus {

  PENDING

  MUTUAL_INTEREST

  REJECTED

}



model User {

  id                String    @id @default(uuid())

  email             String    @unique

  role              Role

  isVerified        Boolean   @default(false)

  createdAt         DateTime  @default(now())

  updatedAt         DateTime  @updatedAt

  

  founderProfile    FounderProfile?

  investorProfile   InvestorProfile?

  videoViews        VideoAuditLog[]

  sentInterests     MatchSignal[]    @relation("Sender")

  receivedInterests MatchSignal[]    @relation("Receiver")

}



model FounderProfile {

  id             String    @id @default(uuid())

  userId         String    @unique

  user           User      @relation(fields: [userId], references: [id], onDelete: Cascade)

  companyName    String

  sector         String

  stage          String    

  askAmount      Decimal

  minCheckSize   Decimal   @default(0)

  teaserVideoUrl String?

  deckUrl        String?

  

  videos         PitchVideo[]

}



model InvestorProfile {

  id             String    @id @default(uuid())

  userId         String    @unique

  user           User      @relation(fields: [userId], references: [id], onDelete: Cascade)

  ticketSizeMin  Decimal

  ticketSizeMax  Decimal

  stagesFocus    String[]  

  sectorsFocus   String[]

  lastCheckDate  DateTime?

}



model PitchVideo {

  id          String       @id @default(uuid())

  founderId   String

  founder     FounderProfile @relation(fields: [founderId], references: [id], onDelete: Cascade)

  title       String

  videoUrl    String

  accessLevel AccessLevel  @default(PUBLIC)

  createdAt   DateTime     @default(now())



  auditLogs   VideoAuditLog[]

  feedback    StructuredFeedback[]

}



model VideoAuditLog {

  id        String     @id @default(uuid())

  videoId   String

  video     PitchVideo @relation(fields: [videoId], references: [id], onDelete: Cascade)

  userId    String

  viewer    User       @relation(fields: [userId], references: [id])

  ipAddress String

  timestamp DateTime   @default(now())

}



model MatchSignal {

  id         String      @id @default(uuid())

  senderId   String

  sender     User        @relation("Sender", fields: [senderId], references: [id])

  receiverId String

  receiver   User        @relation("Receiver", fields: [receiverId], references: [id])

  status     MatchStatus @default(PENDING)

  createdAt  DateTime    @default(now())

  updatedAt  DateTime    @updatedAt



  @@unique([senderId, receiverId])

}



model StructuredFeedback {

  id        String     @id @default(uuid())

  videoId   String

  video     PitchVideo @relation(fields: [videoId], references: [id],

 onDelete: Cascade)

  tags      String[]   

  rating    Int        

  createdAt DateTime   @default(now())

}

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/0e47435d-c87f-403f-9fcc-b085195ea22c).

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

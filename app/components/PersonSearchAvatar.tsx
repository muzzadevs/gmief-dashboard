"use client";

import Image from "next/image";
import { UserRound } from "lucide-react";
import { useState } from "react";

export default function PersonSearchAvatar({ id, hasImage }: { id: number; hasImage: boolean }) {
  const [failed, setFailed] = useState(false);

  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-indigo-100 text-indigo-600">
      {hasImage && !failed ? (
        <Image
          src={`/api/ministerios/${id}/imagen`}
          alt=""
          width={40}
          height={40}
          unoptimized
          className="h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <UserRound aria-hidden="true" className="h-5 w-5" />
      )}
    </span>
  );
}

"use client";

import React from "react";

interface CutoutIconProps {
  tag: string;
  className?: string;
}

export const CUTOUT_SHORT_LABELS: Record<string, string> = {
  left_3_circle: "3 Circles Left",
  iphone_cutout: "iPhone Cutout",
  left_3_vertical_samsung: "Samsung 3-Cam",
  left_4_circle: "4 Circles Left",
  center_4_circle: "Center 4-Cam",
  squircle: "Squircle",
  left_blank_square: "Blank Square",
  left_blank_rect: "Blank Rect",
  left_2_camera: "2-Cam Left",
  left_2_camera_top_flash: "2-Cam + Flash",
  left_2_camera_old: "2-Cam Old",
  horizontal_4_camera: "Horizontal 4",
  left_3_asymmetric_flash: "3-Cam + Flash",
  old_models_fingerprint: "Old + Finger",
  left_4_circle_old: "4-Cam Old",
  assorted_edge_reno: "Edge / Reno",
  random_unique: "Random Shape",
  non_cover_slot: "Torches",
};

export function CutoutSvgIcon({ tag, className = "size-11" }: CutoutIconProps) {
  const bodyStroke = "#52525B";
  const cutoutStroke = "#FFC20E";
  const lensFill = "#FFC20E";
  const islandFill = "#1F1F1F";

  return (
    <svg
      viewBox="0 0 48 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Phone back outline */}
      <rect
        x="6"
        y="3"
        width="36"
        height="58"
        rx="7"
        fill="#0F0F11"
        stroke={bodyStroke}
        strokeWidth="2"
      />

      {tag === "left_3_circle" && (
        <>
          <rect x="10" y="7" width="12" height="27" rx="6" fill={islandFill} stroke={cutoutStroke} strokeWidth="1.5" />
          <circle cx="16" cy="12" r="2.6" fill={lensFill} />
          <circle cx="16" cy="20.5" r="2.6" fill={lensFill} />
          <circle cx="16" cy="29" r="2.6" fill={lensFill} />
        </>
      )}

      {tag === "iphone_cutout" && (
        <>
          <rect x="10" y="7" width="17" height="17" rx="4" fill={islandFill} stroke={cutoutStroke} strokeWidth="1.5" />
          <circle cx="15" cy="12" r="2.6" fill={lensFill} />
          <circle cx="15" cy="19" r="2.6" fill={lensFill} />
          <circle cx="22" cy="15.5" r="2.6" fill={lensFill} />
        </>
      )}

      {tag === "left_3_vertical_samsung" && (
        <>
          <circle cx="14" cy="11.5" r="2.7" fill={lensFill} />
          <circle cx="14" cy="19.5" r="2.7" fill={lensFill} />
          <circle cx="14" cy="27.5" r="2.7" fill={lensFill} />
          <circle cx="20.5" cy="15.5" r="1.4" fill="#151515" />
        </>
      )}

      {tag === "left_4_circle" && (
        <>
          <circle cx="17" cy="17" r="9.5" fill={islandFill} stroke={cutoutStroke} strokeWidth="1.5" />
          <circle cx="14" cy="14" r="2.1" fill={lensFill} />
          <circle cx="20" cy="14" r="2.1" fill={lensFill} />
          <circle cx="14" cy="20" r="2.1" fill={lensFill} />
          <circle cx="20" cy="20" r="2.1" fill={lensFill} />
        </>
      )}

      {tag === "center_4_circle" && (
        <>
          <circle cx="24" cy="19" r="10.5" fill={islandFill} stroke={cutoutStroke} strokeWidth="1.6" />
          <circle cx="20.5" cy="15.5" r="2.2" fill={lensFill} />
          <circle cx="27.5" cy="15.5" r="2.2" fill={lensFill} />
          <circle cx="20.5" cy="22.5" r="2.2" fill={lensFill} />
          <circle cx="27.5" cy="22.5" r="2.2" fill={lensFill} />
        </>
      )}

      {tag === "squircle" && (
        <>
          <rect x="10" y="7" width="17" height="17" rx="6" fill={islandFill} stroke={cutoutStroke} strokeWidth="1.8" />
          <circle cx="15" cy="12.5" r="2" fill={lensFill} />
          <circle cx="22" cy="12.5" r="2" fill={lensFill} />
          <circle cx="15" cy="19" r="2" fill={lensFill} />
        </>
      )}

      {tag === "left_blank_square" && (
        <rect x="10" y="7" width="16" height="16" rx="2.5" fill={islandFill} stroke={cutoutStroke} strokeWidth="1.8" />
      )}

      {tag === "left_blank_rect" && (
        <rect x="10" y="7" width="22" height="16" rx="3" fill={islandFill} stroke={cutoutStroke} strokeWidth="1.8" />
      )}

      {tag === "left_2_camera" && (
        <>
          <rect x="10" y="7" width="11" height="20" rx="5.5" fill={islandFill} stroke={cutoutStroke} strokeWidth="1.5" />
          <circle cx="15.5" cy="12.5" r="2.6" fill={lensFill} />
          <circle cx="15.5" cy="21" r="2.6" fill={lensFill} />
        </>
      )}

      {tag === "left_2_camera_top_flash" && (
        <>
          <rect x="10" y="7" width="11" height="20" rx="5.5" fill={islandFill} stroke={cutoutStroke} strokeWidth="1.5" />
          <circle cx="15.5" cy="12.5" r="2.5" fill={lensFill} />
          <circle cx="15.5" cy="21" r="2.5" fill={lensFill} />
          <circle cx="25.5" cy="10.5" r="1.6" fill="#151515" />
        </>
      )}

      {tag === "left_2_camera_old" && (
        <>
          <rect x="10" y="7" width="10" height="18" rx="4" fill={islandFill} stroke={cutoutStroke} strokeWidth="1.5" />
          <circle cx="15" cy="12" r="2.2" fill={lensFill} />
          <circle cx="15" cy="19.5" r="2.2" fill={lensFill} />
        </>
      )}

      {tag === "horizontal_4_camera" && (
        <>
          <rect x="9" y="8" width="30" height="10" rx="5" fill={islandFill} stroke={cutoutStroke} strokeWidth="1.5" />
          <circle cx="13.5" cy="13" r="2" fill={lensFill} />
          <circle cx="20.5" cy="13" r="2" fill={lensFill} />
          <circle cx="27.5" cy="13" r="2" fill={lensFill} />
          <circle cx="34.5" cy="13" r="2" fill={lensFill} />
        </>
      )}

      {tag === "left_3_asymmetric_flash" && (
        <>
          <circle cx="14" cy="12" r="3.1" fill={lensFill} />
          <circle cx="14" cy="21" r="3.1" fill={lensFill} />
          <circle cx="14" cy="28.5" r="1.9" fill={lensFill} />
          <circle cx="22" cy="16.5" r="1.6" fill="#151515" />
        </>
      )}

      {tag === "old_models_fingerprint" && (
        <>
          <rect x="10" y="7" width="10" height="17" rx="4" fill={islandFill} stroke={cutoutStroke} strokeWidth="1.4" />
          <circle cx="15" cy="12" r="2" fill={lensFill} />
          <circle cx="15" cy="19" r="2" fill={lensFill} />
          <circle cx="24" cy="25" r="4" fill={islandFill} stroke="#151515" strokeWidth="1.4" />
        </>
      )}

      {tag === "left_4_circle_old" && (
        <>
          <rect x="10" y="7" width="15" height="16" rx="3" fill={islandFill} stroke={cutoutStroke} strokeWidth="1.5" />
          <circle cx="14.5" cy="11.5" r="2" fill={lensFill} />
          <circle cx="20.5" cy="11.5" r="2" fill={lensFill} />
          <circle cx="14.5" cy="18.5" r="2" fill={lensFill} />
          <circle cx="20.5" cy="18.5" r="2" fill={lensFill} />
          <circle cx="24" cy="28" r="3.2" fill={islandFill} stroke="#151515" strokeWidth="1.2" />
        </>
      )}

      {tag === "assorted_edge_reno" && (
        <>
          <rect x="10" y="7" width="14" height="21" rx="5" fill={islandFill} stroke={cutoutStroke} strokeWidth="1.5" />
          <circle cx="17" cy="13" r="3" fill={lensFill} />
          <circle cx="14.5" cy="22" r="2" fill={lensFill} />
          <circle cx="19.5" cy="22" r="2" fill="#151515" />
        </>
      )}

      {tag === "random_unique" && (
        <>
          <polygon points="17,8 26,15 22,25 12,25 8,15" fill={islandFill} stroke={cutoutStroke} strokeWidth="1.5" />
          <circle cx="17" cy="17" r="2.6" fill={lensFill} />
        </>
      )}

      {tag === "non_cover_slot" && (
        <>
          <rect x="18" y="14" width="12" height="32" rx="4" fill={islandFill} stroke={cutoutStroke} strokeWidth="1.6" />
          <polygon points="15,14 33,14 29,21 19,21" fill={lensFill} />
        </>
      )}
    </svg>
  );
}

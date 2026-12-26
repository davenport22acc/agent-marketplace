import armchair from "lucide-static/icons/armchair.svg?raw";
import baby from "lucide-static/icons/baby.svg?raw";
import bell from "lucide-static/icons/bell.svg?raw";
import bike from "lucide-static/icons/bike.svg?raw";
import book from "lucide-static/icons/book.svg?raw";
import bot from "lucide-static/icons/bot.svg?raw";
import camera from "lucide-static/icons/camera.svg?raw";
import car from "lucide-static/icons/car.svg?raw";
import check from "lucide-static/icons/check.svg?raw";
import back from "lucide-static/icons/chevron-left.svg?raw";
import next from "lucide-static/icons/chevron-right.svg?raw";
import coffee from "lucide-static/icons/coffee.svg?raw";
import copy from "lucide-static/icons/copy.svg?raw";
import disc from "lucide-static/icons/disc-3.svg?raw";
import dumbbell from "lucide-static/icons/dumbbell.svg?raw";
import flower from "lucide-static/icons/flower-2.svg?raw";
import footprints from "lucide-static/icons/footprints.svg?raw";
import gem from "lucide-static/icons/gem.svg?raw";
import handshake from "lucide-static/icons/handshake.svg?raw";
import headphones from "lucide-static/icons/headphones.svg?raw";
import imagePlus from "lucide-static/icons/image-plus.svg?raw";
import lamp from "lucide-static/icons/lamp-desk.svg?raw";
import laptop from "lucide-static/icons/laptop.svg?raw";
import lock from "lucide-static/icons/lock.svg?raw";
import now from "lucide-static/icons/messages-square.svg?raw";
import pack from "lucide-static/icons/package.svg?raw";
import plus from "lucide-static/icons/plus.svg?raw";
import puzzle from "lucide-static/icons/puzzle.svg?raw";
import search from "lucide-static/icons/search.svg?raw";
import share from "lucide-static/icons/share-2.svg?raw";
import shirt from "lucide-static/icons/shirt.svg?raw";
import phone from "lucide-static/icons/smartphone.svg?raw";
import star from "lucide-static/icons/star.svg?raw";
import tag from "lucide-static/icons/tag.svg?raw";
import tent from "lucide-static/icons/tent.svg?raw";
import alert from "lucide-static/icons/triangle-alert.svg?raw";
import wrench from "lucide-static/icons/wrench.svg?raw";
import x from "lucide-static/icons/x.svg?raw";

const all = { armchair, baby, bell, bike, book, bot, camera, car, check, back, next, coffee, copy, disc, dumbbell, flower, footprints, gem, handshake, headphones, imagePlus, lamp, laptop, lock, now, pack, plus, puzzle, search, share, shirt, phone, star, tag, tent, alert, wrench, x };
export type IconName = keyof typeof all;
const inner = Object.fromEntries(Object.entries(all).map(([k, v]) => [k, v.replace(/<!--[\s\S]*?-->/, "").replace(/<svg[\s\S]*?>|<\/svg>/g, "")]));

export function Icon({ name, size = 20, weight = 1.75 }: { name: IconName; size?: number; weight?: number }) {
  return <svg class="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width={weight} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: inner[name] }} />;
}

export const categoryIcon: Record<string, IconName> = {
  electronics: "laptop", computers: "laptop", phones: "phone", photo: "camera", audio: "headphones", bikes: "bike", sports: "dumbbell", outdoor: "tent", furniture: "armchair", home: "lamp",
  kitchen: "coffee", garden: "flower", tools: "wrench", clothing: "shirt", shoes: "footprints", kids: "baby", toys: "puzzle", books: "book", music: "disc", collectibles: "gem", vehicles: "car", other: "pack",
};

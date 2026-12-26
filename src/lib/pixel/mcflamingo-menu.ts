/**
 * McFlamingo beta menu — names and dollar prices as published on
 * https://www.mcflamingo.com/menu (read 2026-12-26). A beta selection:
 * no alcohol, no build-your-own options. Update when the shop's menu changes.
 */
import { pixFromUsd, type BoothMenuItem } from "./booth-order";

const ROWS: [section: string, id: string, name: string, priceUsd: string][] = [
  ["Signature salads", "curried-cauliflower", "Curried Cauliflower", "19.25"],
  ["Signature salads", "thai-shrimp-salad", "Thai Shrimp Salad", "24.00"],
  ["Signature salads", "salmon-sweet-potato-blueberry", "Salmon Sweet Potato Blueberry", "25.00"],
  ["Signature salads", "red-white-and-blue", "Red White and Blue", "21.00"],
  ["Signature salads", "godzilla", "Godzilla", "17.00"],
  ["Signature salads", "chicken-hommus-salad", "Chicken Hommus Salad", "22.00"],
  [
    "Sandwiches",
    "double-chicken-smash-burger-with-cheese",
    "Double Chicken Smash Burger with Cheese",
    "14.25",
  ],
  ["Sandwiches", "chicken-smash-burger-with-cheese", "Chicken Smash Burger with Cheese", "8.95"],
  [
    "Sandwiches",
    "big-nolan-spicy-double-chicken-burger",
    "Big Nolan Spicy Double Chicken Burger",
    "14.25",
  ],
  ["Sandwiches", "chicken-pickles-sandwich", "Chicken Pickles Sandwich", "13.89"],
  ["Sandwiches", "salmon-fishin-pickles-sandwich", "Salmon Fishin Pickles Sandwich", "18.95"],
  ["Sandwiches", "lentil-burger", "Lentil Burger", "8.50"],
  ["Entrees", "sweet-soy-salmon", "Sweet Soy Salmon", "25.00"],
  ["Entrees", "lentil-patty-and-tahini", "Lentil Patty and Tahini", "17.15"],
  ["Entrees", "chicken-and-broccoli", "Chicken and Broccoli", "23.95"],
  ["Entrees", "shrimp-cashew-curry", "Shrimp Cashew Curry", "23.95"],
  ["Entrees", "diy-chicken-taco", "DIY Chicken Taco", "21.50"],
  ["Snacks & sides", "sweet-potatoes", "Sweet Potatoes", "7.50"],
  ["Snacks & sides", "broccoli", "Broccoli", "8.00"],
  ["Snacks & sides", "brussel-sprouts", "Brussel Sprouts", "9.00"],
  ["Snacks & sides", "smashed-cucumbers", "Smashed Cucumbers", "6.96"],
  ["Snacks & sides", "cauliflower-and-tahini", "Cauliflower and Tahini", "9.25"],
  ["Snacks & sides", "side-rice", "Side Rice", "3.50"],
  ["Snacks & sides", "side-quinoa", "Side Quinoa", "3.50"],
  ["Snacks & sides", "chips", "Chips", "4.00"],
  ["Drinks", "natalies-fresh-juices", "Natalie’s Fresh Juices", "6.00"],
  ["Drinks", "lemonade", "Lemonade", "5.00"],
  ["Drinks", "arnold-palmer", "Arnold Palmer", "5.00"],
  ["Drinks", "tea-black-unsweetened", "Tea Black Unsweetened", "2.50"],
  ["Drinks", "mango-lassi", "Mango Lassi", "10.00"],
];

export function mcflamingoBetaMenu(): BoothMenuItem[] {
  return ROWS.map(([section, id, name, priceUsd]) => ({
    id,
    name,
    section,
    priceUsd,
    pricePix: pixFromUsd(priceUsd),
  }));
}

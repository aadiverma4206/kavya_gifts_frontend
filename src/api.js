import {
  getActiveProducts,
  getProductsByCategory as getProductsByCategoryService,
  getProductById as getProductByIdService,
} from "./services/productService.js";

export async function getAllProducts() {
  return getActiveProducts();
}

export async function getProductsByCategory(category) {
  return getProductsByCategoryService(category);
}

export async function getProductById(productId) {
  return getProductByIdService(productId);
}
